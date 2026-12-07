"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Bounds, ContactShadows, RoundedBox } from "@react-three/drei";
import type { DesignElement, ProductConfiguration } from "@ums/shared";
import { Canvas3D } from "@/components/three/canvas-3d";
import { StudioLighting } from "@/features/products/product-preview-3d";
import { mostContrastingColorId } from "@/features/products/garment-colors";
import {
  FabricMesh,
  useGarmentMeshes,
  type GarmentMesh,
} from "@/features/editor/components/garment";
import { DecalElement } from "@/features/editor/components/decal-element";
import { intersectionToHit } from "@/features/editor/lib/placement";
import { rasterizeText, TEXT_PAD_EM, type TextSpec } from "@/features/editor/lib/textures";
import { stagePose, type StoryMark } from "./story-choreography";

/**
 * Where each print goes, relative to the garment's `Body` mesh (required on every model), so any
 * garment works without per-model numbers. Rays are cast from outside towards the garment; the
 * first surface they reach must be a printable panel (one with a placement region).
 *   chest  — front, wearer's left (viewer's right), upper chest
 *   sleeve — wearer's left sleeve (+x side), upper arm
 *   back   — centre back, between the shoulder blades
 */
const MARKS: Record<
  StoryMark,
  {
    from: (b: THREE.Box3) => THREE.Vector3;
    dir: THREE.Vector3;
    widthCm: number;
    logo: 0 | 1;
    /** Re-aim at the middle (depth) of the panel the first ray reached, e.g. a sleeve. */
    centreZ?: boolean;
  }
> = {
  chest: {
    from: (b) => frac(b, 0.72, 0.78, null).setZ(b.max.z + 1),
    dir: new THREE.Vector3(0, 0, -1),
    widthCm: 16 / 3, // 8 cm ÷ 1.5
    logo: 0,
  },
  sleeve: {
    from: (b) => frac(b, null, 0.7, 0.5).setX(b.max.x + 1),
    dir: new THREE.Vector3(-1, 0, 0),
    widthCm: 6,
    logo: 0,
    centreZ: true,
  },
  back: {
    from: (b) => frac(b, 0.5, 0.62, null).setZ(b.min.z - 1),
    dir: new THREE.Vector3(0, 0, 1),
    widthCm: 24,
    logo: 1,
  },
};

/** A point at fractions of the box (null → 0, set by the caller). */
function frac(b: THREE.Box3, fx: number | null, fy: number | null, fz: number | null) {
  const at = (f: number | null, lo: number, hi: number) => (f === null ? 0 : lo + f * (hi - lo));
  return new THREE.Vector3(
    at(fx, b.min.x, b.max.x),
    at(fy, b.min.y, b.max.y),
    at(fz, b.min.z, b.max.z),
  );
}

interface Placed {
  mark: StoryMark;
  element: DesignElement;
}

/**
 * Lettering set under the chest logo (e.g. "EST. 1924"), in the first configured font: sized so
 * the inked line is exactly as wide as the logo, a small gap below it.
 */
const LETTERING = { gapCm: 0.25, letterSpacing: 0.08, lineHeight: 1 };

/**
 * Width of the inked lettering line in em (padding excluded), measured in the real font; null
 * until the font has loaded. Text decals are sized by height, so this turns a target width into
 * a size.
 */
function useLetteringWidthEm(config: ProductConfiguration, lettering: string | null) {
  const font = config.fonts[0];
  const [measured, setMeasured] = useState<{ key: string; em: number } | null>(null);
  const spec: TextSpec | null =
    font && lettering
      ? {
          text: lettering,
          font,
          letterSpacing: LETTERING.letterSpacing,
          lineHeight: LETTERING.lineHeight,
          align: "center",
        }
      : null;
  const key = spec ? `${spec.font.id}|${spec.text}` : null;
  useEffect(() => {
    if (!spec || !key) return;
    let live = true;
    void rasterizeText(spec, 128).then(({ aspect, heightEm }) => {
      if (live) setMeasured({ key, em: aspect * heightEm - 2 * TEXT_PAD_EM });
    });
    return () => {
      live = false;
    };
    // `key` covers everything `spec` holds that changes the measurement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return measured && measured.key === key ? measured.em : null;
}

/** Garment bounds in model space, and the prints placed on it. */
function useStoryLayout(
  meshes: GarmentMesh[],
  config: ProductConfiguration,
  garmentHex: string | null,
  lettering: string | null,
) {
  const letteringWidthEm = useLetteringWidthEm(config, lettering);
  return useMemo(() => {
    // Double-sided like the fabric itself, so rays meet the same surfaces the visitor sees.
    const probeMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const probes = meshes.map((m) => {
      const probe = new THREE.Mesh(m.geometry, probeMaterial);
      probe.name = m.name;
      probe.matrixAutoUpdate = false;
      probe.matrix.copy(m.matrix);
      probe.matrixWorld.copy(m.matrix);
      return probe;
    });
    const boxOf = (p: THREE.Mesh) => {
      p.geometry.computeBoundingBox();
      return p.geometry.boundingBox!.clone().applyMatrix4(p.matrix);
    };
    const bounds = probes.reduce((acc, p) => acc.union(boxOf(p)), new THREE.Box3());
    const body = probes.find((p) => p.name === "Body");
    const printable = new Map(config.regions.map((r) => [r.meshName, r.id]));
    const placed: Placed[] = [];
    const bodyBox = body ? boxOf(body) : bounds.clone();
    if (body) {
      const raycaster = new THREE.Raycaster();
      const cast = (origin: THREE.Vector3, dir: THREE.Vector3) => {
        raycaster.set(origin, dir);
        return raycaster
          .intersectObjects(probes, false)
          .map((i) => intersectionToHit(i, dir))
          .find((h) => h !== null);
      };
      for (const mark of Object.keys(MARKS) as StoryMark[]) {
        const spec = MARKS[mark];
        const logo = config.logos[spec.logo] ?? config.logos[0];
        if (!logo) continue;
        const origin = spec.from(bodyBox);
        let first = cast(origin, spec.dir);
        if (spec.centreZ) {
          // Scan across the garment's depth at this height: the side panel the rays meet most
          // (other than the body) is the sleeve; aim at the middle of where it is hit. Sleeves
          // hang at an angle, so neither the body's nor the sleeve's box centre is reliable.
          const hitsZ = new Map<string, number[]>();
          for (let i = 0; i <= 32; i++) {
            const z = bounds.min.z + ((bounds.max.z - bounds.min.z) * i) / 32;
            const hit = cast(origin.clone().setZ(z), spec.dir);
            if (hit && hit.meshName !== body.name && printable.has(hit.meshName))
              hitsZ.set(hit.meshName, [...(hitsZ.get(hit.meshName) ?? []), z]);
          }
          const zs = [...hitsZ.values()].sort((a, b) => b.length - a.length)[0];
          first = zs ? cast(origin.setZ((zs[0]! + zs[zs.length - 1]!) / 2), spec.dir) : undefined;
        }
        const regionId = first && printable.get(first.meshName);
        if (!first || !regionId) continue;
        const tintColorId =
          logo.tintable && garmentHex
            ? mostContrastingColorId(config, logo.colorIds, garmentHex)
            : null;
        const surface = {
          regionId,
          meshName: first.meshName,
          position: first.position,
          normal: first.normal,
          uv: first.uv,
          rotation: 0,
          opacity: 1,
          hidden: false,
          locked: false,
        };
        placed.push({
          mark,
          element: {
            ...surface,
            id: `story-${mark}`,
            type: "logo",
            logoId: logo.id,
            widthCm: spec.widthCm,
            tintColorId,
          },
        });

        // Lettering centred under the chest logo, in the logo's tint (or the most legible colour).
        const font = config.fonts[0];
        if (mark !== "chest" || !lettering || !font || !letteringWidthEm) continue;
        const sizeCm = spec.widthCm / letteringWidthEm;
        const logoHeightCm = spec.widthCm / logo.aspectRatio;
        const dropM = (logoHeightCm / 2 + LETTERING.gapCm + sizeCm / 2) / 100;
        const under = cast(origin.clone().setY(origin.y - dropM), spec.dir);
        const underRegion = under && printable.get(under.meshName);
        const colorId =
          tintColorId ??
          (garmentHex
            ? mostContrastingColorId(
                config,
                config.colors.map((c) => c.id),
                garmentHex,
              )
            : null);
        if (!under || !underRegion || !colorId) continue;
        placed.push({
          mark,
          element: {
            ...surface,
            regionId: underRegion,
            meshName: under.meshName,
            position: under.position,
            normal: under.normal,
            uv: under.uv,
            id: "story-chest-lettering",
            type: "text",
            text: lettering,
            fontId: font.id,
            sizeCm,
            colorId,
            letterSpacing: LETTERING.letterSpacing,
            lineHeight: LETTERING.lineHeight,
            align: "center",
          },
        });
      }
    }
    return { bounds, bodyBox, placed };
  }, [meshes, config, garmentHex, lettering, letteringWidthEm]);
}

const BAG_FILM = "#f6f3ee";

/**
 * Packed like a retail garment bag (folded, front up): the hood folds down behind the collar,
 * the sleeves fold behind the body and the hem folds up, so only the chest-and-pocket block of
 * the front shows. Fractions are of the `Body` mesh: the fold line sits this far up its height.
 */
const FOLD = {
  hemUp: 0.3,
  /** Above the body's top edge (shoulder seam), so the collar and hood base stay as a neckline. */
  collarM: 0.012,
  /** Inside the body's side seams: they curve in at the waist, so folding on them would leave
   *  a ragged edge and bits of sleeve at the shoulders. */
  sideM: 0.03,
};
/** The folded block is shown larger than the loose garment (it is shorter and narrower). */
const PACK_SCALE = 1.22;
/** Pressed flat front to back. */
const PACK_DEPTH = 0.35;

/** The visible block once folded, in model space. */
function foldedBlock(bounds: THREE.Box3, body: THREE.Box3) {
  const h = body.max.y - body.min.y;
  return new THREE.Box3(
    new THREE.Vector3(body.min.x + FOLD.sideM, body.min.y + FOLD.hemUp * h, bounds.min.z),
    new THREE.Vector3(body.max.x - FOLD.sideM, body.max.y + FOLD.collarM, bounds.max.z),
  );
}

function StoryGarment({
  config,
  zoneColors,
  garmentHex,
  lettering,
  progress,
}: {
  config: ProductConfiguration;
  zoneColors: Record<string, string>;
  garmentHex: string | null;
  lettering: string | null;
  progress: RefObject<number>;
}) {
  const meshes = useGarmentMeshes(config.model.url, config);
  const { bounds, bodyBox, placed } = useStoryLayout(meshes, config, garmentHex, lettering);
  const markById = useMemo(
    () => new Map(placed.map((p) => [p.element.id, p.mark] as const)),
    [placed],
  );
  const centre = useMemo(() => bounds.getCenter(new THREE.Vector3()), [bounds]);
  const size = useMemo(() => bounds.getSize(new THREE.Vector3()), [bounds]);
  const block = useMemo(() => foldedBlock(bounds, bodyBox), [bounds, bodyBox]);
  const blockCentre = useMemo(() => block.getCenter(new THREE.Vector3()), [block]);
  const blockSize = useMemo(() => block.getSize(new THREE.Vector3()), [block]);

  // Folding is shown with clipping planes that sweep in from the garment's outline to the fold
  // lines (hood down, sleeves in, hem up) — kept in model space, moved with the garment.
  // (The canvas enables local clipping: StoryStage's onCreated.)
  // Per-frame scratch planes (mutated in useFrame, never rendered from React state).
  const clip = useRef({
    local: [0, 1, 2, 3].map(() => new THREE.Plane()),
    world: [0, 1, 2, 3].map(() => new THREE.Plane()),
  });

  const hexByMesh = useMemo(() => {
    const out = new Map<string, string>();
    for (const z of config.zones) {
      const hex = config.colors.find((c) => c.id === zoneColors[z.key])?.hex;
      if (hex) for (const m of z.meshNames) out.set(m, hex);
    }
    return out;
  }, [config, zoneColors]);

  const holder = useRef<THREE.Group>(null);
  const garment = useRef<THREE.Group>(null);
  const bag = useRef<THREE.Group>(null);
  const bagFilm = useRef<THREE.MeshPhysicalMaterial>(null);
  const bagTrim = useRef<THREE.MeshStandardMaterial[]>([]);
  const x = useRef(progress.current ?? 0);

  // Packed: folded to the chest block, centred, pressed flat, in a clear bag cut to fit it.
  const bagSize = useMemo(
    () =>
      [
        blockSize.x * PACK_SCALE + 0.09,
        blockSize.y * PACK_SCALE + 0.15,
        size.z * PACK_SCALE * PACK_DEPTH + 0.03,
      ] as const,
    [blockSize, size],
  );

  useFrame((state, dt) => {
    // Ease towards the scroll position so a flick of the wheel still turns the garment smoothly.
    x.current = THREE.MathUtils.damp(x.current, progress.current ?? 0, 7, dt);
    const pose = stagePose(x.current);
    const g = garment.current;
    if (g) {
      const p = pose.pack;
      g.rotation.y = pose.yaw;
      const s = 1 + (PACK_SCALE - 1) * p;
      const sz = s * (1 - (1 - PACK_DEPTH) * p);
      g.scale.set(s, s, sz);
      // Scale about a pivot that slides from the garment's centre to the folded block's centre,
      // which ends up where the garment's centre was: the block is centred in the frame.
      const px = THREE.MathUtils.lerp(centre.x, blockCentre.x, p);
      const py = THREE.MathUtils.lerp(centre.y, blockCentre.y, p);
      g.position.set(centre.x - s * px, centre.y - s * py, centre.z * (1 - sz));

      // Fold lines, swept in from just outside the outline (nothing cut while loose).
      const fold = (from: number, to: number) => THREE.MathUtils.lerp(from, to, p);
      const pad = 0.05;
      const { local, world } = clip.current;
      const [hem, collar, left, right] = local;
      hem!.set(new THREE.Vector3(0, 1, 0), -fold(bounds.min.y - pad, block.min.y));
      collar!.set(new THREE.Vector3(0, -1, 0), fold(bounds.max.y + pad, block.max.y));
      left!.set(new THREE.Vector3(1, 0, 0), -fold(bounds.min.x - pad, block.min.x));
      right!.set(new THREE.Vector3(-1, 0, 0), fold(bounds.max.x + pad, block.max.x));
      g.updateMatrixWorld();
      local.forEach((pl, i) => world[i]!.copy(pl).applyMatrix4(g.matrixWorld));

      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          // Every fabric and print material shares the planes (prints load later, so check).
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) if (m.clippingPlanes !== world) m.clippingPlanes = world;
        }
        const mark = markById.get(o.userData.elementId as string);
        if (!mark) return;
        const v = pose.marks[mark];
        o.visible = v > 0.01;
        (mesh.material as THREE.Material).opacity = v;
      });
    }
    const h = holder.current;
    if (h) {
      // A packed bag floats gently and leans a touch, like a product shot.
      h.position.y = Math.sin(state.clock.elapsedTime * 1.2) * 0.006 * pose.pack;
      h.rotation.z = -0.035 * pose.pack;
    }
    if (bag.current) bag.current.visible = pose.pack > 0.01;
    if (bagFilm.current) bagFilm.current.opacity = 0.18 * pose.pack;
    bagTrim.current.forEach((m, i) => (m.opacity = (i === 0 ? 0.6 : 0.8) * pose.pack));
    if (bag.current) bag.current.scale.setScalar(1.06 - 0.06 * pose.pack);
  });

  const [bw, bh, bd] = bagSize;
  const header = 0.07;

  return (
    <group ref={holder}>
      {/* Frames the loose garment once; turning and packing stay within that frame. */}
      <Bounds fit clip margin={1.15}>
        <group ref={garment}>
          {meshes.map((mesh) => (
            <FabricMesh
              key={mesh.name}
              mesh={mesh}
              hex={hexByMesh.get(mesh.name) ?? null}
              easeColor
            >
              {placed
                .filter((p) => p.element.meshName === mesh.name)
                .map((p, i) => (
                  <DecalElement
                    key={p.element.id}
                    element={p.element}
                    config={config}
                    renderOrder={i + 1}
                    unitsPerMetre={mesh.unitsPerMetre}
                    selected={false}
                  />
                ))}
            </FabricMesh>
          ))}
        </group>
      </Bounds>
      {/* Raised a little: the header strip sits above the folded garment. */}
      <group ref={bag} position={[centre.x, centre.y + 0.03, centre.z]} visible={false}>
        <RoundedBox args={[bw, bh, bd]} radius={0.012} smoothness={4}>
          <meshPhysicalMaterial
            ref={bagFilm}
            color={BAG_FILM}
            transparent
            opacity={0}
            roughness={0.3}
            clearcoat={1}
            clearcoatRoughness={0.2}
            depthWrite={false}
          />
        </RoundedBox>
        {/* Frosted header strip with its zip seal, as on a resealable garment bag. */}
        <mesh position={[0, bh / 2 - header / 2, bd / 2 + 0.001]}>
          <planeGeometry args={[bw - 0.01, header]} />
          <meshStandardMaterial
            ref={(m) => {
              if (m) bagTrim.current[0] = m;
            }}
            color={BAG_FILM}
            transparent
            opacity={0}
            roughness={0.6}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, bh / 2 - header - 0.008, bd / 2 + 0.002]}>
          <planeGeometry args={[bw * 0.92, 0.004]} />
          <meshStandardMaterial
            ref={(m) => {
              if (m) bagTrim.current[1] = m;
            }}
            color="#ffffff"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * The scroll story's 3D stage: the real garment, turned, printed and finally packed as the
 * visitor scrolls. `progress` (0…STORY_STEPS, see story-choreography) is read every frame, so
 * scrolling never re-renders React; colours come in through `zoneColors` and blend.
 */
export function StoryStage({
  config,
  zoneColors,
  garmentHex,
  lettering,
  progress,
}: {
  config: ProductConfiguration;
  zoneColors: Record<string, string>;
  /** Shell colour the prints should stand out against. */
  garmentHex: string | null;
  /** Short line set under the chest logo (copy, e.g. "EST. 1924"); null for none. */
  lettering: string | null;
  progress: RefObject<number>;
}) {
  const front = config.model.cameraPresets.front;
  return (
    <Canvas3D
      dpr={[1, 1.75]}
      camera={{ position: front.position, fov: 30 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      // The packed garment is folded with per-material clipping planes.
      onCreated={({ gl }) => void (gl.localClippingEnabled = true)}
      style={{ pointerEvents: "none" }}
    >
      <StudioLighting />
      <Suspense fallback={null}>
        <StoryGarment
          config={config}
          zoneColors={zoneColors}
          garmentHex={garmentHex}
          lettering={lettering}
          progress={progress}
        />
        <ContactShadows
          position={[0, -0.08, 0]}
          opacity={0.3}
          scale={2.4}
          blur={2.4}
          far={1.2}
          frames={1}
        />
      </Suspense>
    </Canvas3D>
  );
}
