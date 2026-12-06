"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import type { DesignDocument, ProductConfiguration } from "@ums/shared";
import { intersectionToHit } from "../lib/placement";
import {
  contrastingColorId,
  resolveRegion,
  useDragStore,
  useEditorStore,
  useHoverStore,
  type SurfaceHit,
} from "../state/editor-store";
import { t } from "@/i18n";
import { DecalElement } from "./decal-element";
import { createRegionOverlayTexture } from "../lib/region-overlay";
import { registerGarmentMeshes } from "../lib/spot-hit";
import {
  applyFabricColor,
  createFabricMaterial,
  easeFabricColor,
  fabricColorFor,
} from "../lib/fabric-material";

export interface GarmentMesh {
  name: string;
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  zoneKey: string | null;
  sourceMaterial: THREE.Material | THREE.Material[];
  /** Mesh-local units per metre (1 for models authored in metres). */
  unitsPerMetre: number;
  /** Morph-target weights of the source mesh (blend shapes), if the model has any. */
  morphInfluences: number[] | undefined;
}

const CLICK_SLOP_PX = 6;
const noRaycast = () => null;

function stopOrbit(controls: unknown) {
  const c = controls as { enabled: boolean; cancel?: () => void } | null;
  if (!c) return;
  c.cancel?.();
  c.enabled = false;
}

/** Collects named meshes with their transforms relative to the glTF scene root. */
export function useGarmentMeshes(url: string, config: ProductConfiguration): GarmentMesh[] {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const zoneByMesh = new Map<string, string>();
    for (const z of config.zones) for (const m of z.meshNames) zoneByMesh.set(m, z.key);
    const out: GarmentMesh[] = [];
    scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld);
      out.push({
        unitsPerMetre: 3 / (Math.abs(scale.x) + Math.abs(scale.y) + Math.abs(scale.z)),
        name: mesh.name,
        geometry: mesh.geometry,
        matrix: mesh.matrixWorld.clone(),
        zoneKey: zoneByMesh.get(mesh.name) ?? null,
        sourceMaterial: mesh.material,
        morphInfluences: mesh.morphTargetInfluences ? [...mesh.morphTargetInfluences] : undefined,
      });
    });
    return out;
  }, [scene, config.zones]);
}

export function FabricMesh({
  mesh,
  hex,
  overlay = null,
  easeColor = false,
  children,
}: {
  mesh: GarmentMesh;
  hex: string | null;
  overlay?: THREE.Texture | null;
  /** Blend colour changes over a few frames (display stages) instead of switching at once. */
  easeColor?: boolean;
  children?: React.ReactNode;
}) {
  // One material per mesh for its lifetime (keeps the model's maps); colour changes mutate it.
  const material = useMemo(() => createFabricMaterial(mesh.sourceMaterial), [mesh.sourceMaterial]);
  useEffect(() => () => material.dispose(), [material]);
  const target = useRef<THREE.Color | null>(null);
  useEffect(() => {
    // The first colour is applied at once; later ones blend when easing is on.
    if (!easeColor || !target.current) applyFabricColor(material, hex);
    target.current = fabricColorFor(material, hex);
  }, [hex, material, easeColor]);
  useFrame((_, dt) => {
    if (easeColor && target.current)
      easeFabricColor(material, target.current, 1 - Math.exp(-dt * 6));
  });

  // A mesh created from a geometry with morph targets needs its influences array, or three.js
  // throws on every frame. (Prepared models have their blend shapes baked out already.)
  const meshRef = useRef<THREE.Mesh>(null);
  useLayoutEffect(() => {
    const m = meshRef.current;
    if (!m || !Object.keys(mesh.geometry.morphAttributes).length) return;
    m.updateMorphTargets();
    mesh.morphInfluences?.forEach((w, i) => {
      if (m.morphTargetInfluences && i < m.morphTargetInfluences.length)
        m.morphTargetInfluences[i] = w;
    });
  }, [mesh]);

  const { position, quaternion, scale } = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    mesh.matrix.decompose(p, q, s);
    return { position: p, quaternion: q, scale: s };
  }, [mesh.matrix]);

  return (
    <mesh
      ref={meshRef}
      name={mesh.name}
      geometry={mesh.geometry}
      material={material}
      position={position}
      quaternion={quaternion}
      scale={scale}
      userData={{ garment: true }}
      castShadow
      receiveShadow
    >
      {overlay && (
        // Allowed-placement highlight, drawn in the mesh's own UV space.
        <mesh geometry={mesh.geometry} raycast={noRaycast} renderOrder={1}>
          <meshBasicMaterial
            map={overlay}
            transparent
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
            toneMapped={false}
          />
        </mesh>
      )}
      {children}
    </mesh>
  );
}

function firstGarmentHit(e: ThreeEvent<PointerEvent>, measureThickness = false): SurfaceHit | null {
  const hit = e.intersections.find((i) => i.object.userData.garment);
  return hit ? intersectionToHit(hit, e.ray.direction, { measureThickness }) : null;
}

function firstElementHit(e: ThreeEvent<PointerEvent>): string | null {
  const garmentDistance =
    e.intersections.find((i) => i.object.userData.garment)?.distance ?? Infinity;
  const el = e.intersections.find((i) => typeof i.object.userData.elementId === "string");
  // Decals sit on the surface; accept them when not hidden behind other geometry.
  return el && el.distance <= garmentDistance + 0.01
    ? (el.object.userData.elementId as string)
    : null;
}

export function Garment({ config, doc }: { config: ProductConfiguration; doc: DesignDocument }) {
  const meshes = useGarmentMeshes(config.model.url, config);
  useEffect(() => registerGarmentMeshes(meshes), [meshes]);
  const selectedId = useEditorStore((s) => s.selectedId);
  const interaction = useEditorStore((s) => s.interaction);
  const drag = useDragStore();
  const hover = useHoverStore();
  const down = useRef<{ x: number; y: number } | null>(null);
  const getThree = useThree((s) => s.get);

  const colorHex = useMemo(() => new Map(config.colors.map((c) => [c.id, c.hex])), [config.colors]);
  const zoneHex = (zoneKey: string | null) => {
    if (!zoneKey) return null;
    const id = doc.zoneColors[zoneKey];
    return (id && colorHex.get(id)) || null;
  };

  // Element placements, with the dragged element following the transient drag hit.
  const draggingId = interaction.mode === "dragging" ? interaction.elementId : null;
  const placements = doc.elements.map((el, index) => {
    const live = el.id === draggingId && drag.hit && drag.valid ? drag.hit : null;
    return {
      el,
      index,
      meshName: live?.meshName ?? el.meshName,
      position: live?.position,
      normal: live?.normal,
    };
  });

  // Ghost preview for the element being placed.
  const pending = interaction.mode === "placing" ? interaction.pending : null;
  const ghostElement = useMemo(() => {
    if (!pending) return null;
    if (pending.type === "logo") {
      const logo = config.logos.find((l) => l.id === pending.logoId);
      if (!logo) return null;
      return {
        id: "__ghost",
        type: "logo" as const,
        logoId: logo.id,
        widthCm: config.limits.logoWidthCm.default,
        // Same contrast-aware default the placed logo gets (previewed against the body).
        tintColorId: logo.tintable
          ? (contrastingColorId(config, doc, config.zones[0]?.meshNames[0] ?? "", logo.colorIds) ??
            null)
          : null,
        regionId: "",
        meshName: "",
        position: [0, 0, 0] as [number, number, number],
        normal: [0, 0, 1] as [number, number, number],
        uv: [0, 0] as [number, number],
        rotation: 0,
        opacity: 1,
        hidden: false,
        locked: false,
      };
    }
    const font = config.fonts[0];
    const color = config.colors[0];
    if (!font || !color) return null;
    return {
      id: "__ghost",
      type: "text" as const,
      text: t.editor.text.placeholder,
      fontId: font.id,
      colorId: color.id,
      sizeCm: config.limits.textSizeCm.default,
      letterSpacing: 0.04,
      lineHeight: 1.1,
      align: "center" as const,
      regionId: "",
      meshName: "",
      position: [0, 0, 0] as [number, number, number],
      normal: [0, 0, 1] as [number, number, number],
      uv: [0, 0] as [number, number],
      rotation: 0,
      opacity: 1,
      hidden: false,
      locked: false,
    };
  }, [pending, config, doc]);

  // Highlight where the pending/dragged element type may go.
  const activeType =
    interaction.mode === "placing"
      ? interaction.pending.type
      : interaction.mode === "dragging"
        ? doc.elements.find((e) => e.id === interaction.elementId)?.type
        : undefined;
  const overlays = useMemo(() => {
    const map = new Map<string, THREE.Texture>();
    if (!activeType) return map;
    const byMesh = new Map<string, typeof config.regions>();
    for (const r of config.regions)
      if (r.allowedTypes.includes(activeType))
        byMesh.set(r.meshName, [...(byMesh.get(r.meshName) ?? []), r]);
    for (const [mesh, regions] of byMesh) map.set(mesh, createRegionOverlayTexture(regions));
    return map;
  }, [activeType, config]);
  useEffect(() => () => overlays.forEach((t) => t.dispose()), [overlays]);

  /* Pointer handling ------------------------------------------------------------------------ */

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    // R3F invokes a group's handler once per intersected descendant mesh; e.intersections
    // already holds every hit, so handle the event once and stop it here.
    e.stopPropagation();
    down.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
    const state = useEditorStore.getState();
    if (state.interaction.mode !== "idle") return;
    const elementId = firstElementHit(e);
    if (elementId) {
      e.stopPropagation();
      const el = state.doc?.elements.find((x) => x.id === elementId);
      state.select(elementId);
      if (el && !el.locked) {
        // Stop the orbit gesture that this same pointerdown would otherwise start.
        stopOrbit(getThree().controls);
        useDragStore.getState().setHit(null, false);
        state.startDrag(elementId);
      }
    }
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    // R3F invokes a group's handler once per intersected descendant mesh; e.intersections
    // already holds every hit, so handle the event once and stop it here.
    e.stopPropagation();
    const state = useEditorStore.getState();
    const { config: cfg, doc: d, interaction: it } = state;
    if (!cfg || !d) return;
    if (it.mode === "placing") {
      const hit = firstGarmentHit(e);
      const valid = !!hit && !!resolveRegion(cfg, d, hit, it.pending.type).region;
      useHoverStore.getState().setHit(hit, valid);
    } else if (it.mode === "dragging") {
      const el = d.elements.find((x) => x.id === it.elementId);
      const hit = firstGarmentHit(e);
      if (!el || !hit) return;
      const valid = !!resolveRegion(cfg, d, hit, el.type, el.id).region;
      // Only follow the pointer inside permitted regions; the element stays at its last valid spot.
      if (valid) useDragStore.getState().setHit(hit, true);
    }
  };

  const onPointerUp = (e: ThreeEvent<PointerEvent>) => {
    // R3F invokes a group's handler once per intersected descendant mesh; e.intersections
    // already holds every hit, so handle the event once and stop it here.
    e.stopPropagation();
    const start = down.current;
    down.current = null;
    const moved = start
      ? Math.hypot(e.nativeEvent.clientX - start.x, e.nativeEvent.clientY - start.y)
      : 0;
    const state = useEditorStore.getState();
    if (state.interaction.mode === "placing" && moved < CLICK_SLOP_PX) {
      const hit = firstGarmentHit(e, true);
      if (hit) state.placeAt(hit);
      useHoverStore.getState().setHit(null, false);
    } else if (state.interaction.mode === "idle" && moved < CLICK_SLOP_PX && !firstElementHit(e)) {
      state.select(null);
    }
  };

  const onPointerLeave = () => {
    if (useEditorStore.getState().interaction.mode === "placing")
      useHoverStore.getState().setHit(null, false);
  };

  return (
    <group
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerLeave}
    >
      {meshes.map((mesh) => (
        <FabricMesh
          key={mesh.name}
          mesh={mesh}
          hex={zoneHex(mesh.zoneKey)}
          overlay={overlays.get(mesh.name) ?? null}
        >
          {placements
            .filter((p) => p.meshName === mesh.name && !p.el.hidden)
            .map((p) => (
              <DecalElement
                key={p.el.id}
                element={p.el}
                config={config}
                position={p.position}
                normal={p.normal}
                renderOrder={p.index + 1}
                unitsPerMetre={mesh.unitsPerMetre}
                selected={p.el.id === selectedId}
              />
            ))}
          {ghostElement && hover.hit?.meshName === mesh.name && (
            <DecalElement
              key="__ghost"
              element={ghostElement}
              config={config}
              position={hover.hit.position}
              normal={hover.hit.normal}
              renderOrder={500}
              unitsPerMetre={mesh.unitsPerMetre}
              selected={false}
              ghost={hover.valid ? "valid" : "invalid"}
            />
          )}
        </FabricMesh>
      ))}
    </group>
  );
}
