"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { type ThreeEvent } from "@react-three/fiber";
import { Canvas3D } from "@/components/three/canvas-3d";
import { Bounds, Environment, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";

export interface RegionOverlay {
  meshName: string;
  uvMin: [number, number];
  uvMax: [number, number];
  color?: string;
}

/** A point drawn on a mesh at a UV position (e.g. a placement spot). */
export interface UvMarker {
  meshName: string;
  uv: [number, number];
  active?: boolean;
}

interface Props {
  url: string;
  colorsByMesh?: Record<string, string>;
  highlight?: string[];
  regions?: RegionOverlay[];
  onMeshClick?: (name: string) => void;
  /** Called with the clicked mesh and the UV under the pointer. */
  onSurfacePick?: (meshName: string, uv: [number, number]) => void;
  markers?: UvMarker[];
  showLabels?: boolean;
}

/** Transparent texture with UV regions and markers drawn in (canvas Y is flipped vs. V). */
function regionTexture(regions: RegionOverlay[], markers: UvMarker[]) {
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  for (const r of regions) {
    const x = r.uvMin[0] * size;
    const y = (1 - r.uvMax[1]) * size;
    const w = (r.uvMax[0] - r.uvMin[0]) * size;
    const h = (r.uvMax[1] - r.uvMin[1]) * size;
    ctx.fillStyle = (r.color ?? "#4F8CFF") + "55";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = r.color ?? "#4F8CFF";
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, w, h);
  }
  for (const m of markers) {
    const x = m.uv[0] * size;
    const y = (1 - m.uv[1]) * size;
    ctx.beginPath();
    ctx.arc(x, y, m.active ? 30 : 24, 0, Math.PI * 2);
    ctx.fillStyle = m.active ? "#F59E0B" : "#1F3FA8";
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Model({
  url,
  colorsByMesh,
  highlight,
  regions,
  onMeshClick,
  onSurfacePick,
  markers,
  hovered,
  setHovered,
}: Props & { hovered: string | null; setHovered: (name: string | null) => void }) {
  const { scene } = useGLTF(url);

  const meshes = useMemo(() => {
    scene.updateMatrixWorld(true);
    const out: {
      name: string;
      geometry: THREE.BufferGeometry;
      matrix: THREE.Matrix4;
      map: THREE.Texture | null;
    }[] = [];
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = (
        Array.isArray(m.material) ? m.material[0] : m.material
      ) as THREE.MeshStandardMaterial;
      out.push({
        name: m.name,
        geometry: m.geometry,
        matrix: m.matrixWorld.clone(),
        map: src?.map ?? null,
      });
    });
    return out;
  }, [scene]);

  const overlays = useMemo(() => {
    const names = new Set([
      ...(regions ?? []).map((r) => r.meshName),
      ...(markers ?? []).map((m) => m.meshName),
    ]);
    return new Map(
      [...names].map((name) => [
        name,
        regionTexture(
          (regions ?? []).filter((r) => r.meshName === name),
          (markers ?? []).filter((m) => m.meshName === name),
        ),
      ]),
    );
  }, [regions, markers]);
  useEffect(() => () => overlays.forEach((t) => t.dispose()), [overlays]);

  return (
    <Bounds fit clip observe margin={1.15}>
      <group>
        {meshes.map((m) => {
          const lit = highlight?.includes(m.name) || hovered === m.name;
          const overlay = overlays.get(m.name);
          return (
            <group key={m.name} matrixAutoUpdate={false} matrix={m.matrix}>
              <mesh
                geometry={m.geometry}
                onPointerOver={(e: ThreeEvent<PointerEvent>) => {
                  e.stopPropagation();
                  setHovered(m.name);
                }}
                onPointerOut={() => setHovered(null)}
                onClick={(e: ThreeEvent<MouseEvent>) => {
                  e.stopPropagation();
                  onMeshClick?.(m.name);
                  if (onSurfacePick && e.uv) onSurfacePick(m.name, [e.uv.x, e.uv.y]);
                }}
              >
                <meshStandardMaterial
                  map={m.map}
                  color={colorsByMesh?.[m.name] ?? (m.map ? "#ffffff" : "#b9b6ae")}
                  roughness={0.85}
                  side={THREE.DoubleSide}
                  emissive={lit ? "#4F8CFF" : "#000000"}
                  emissiveIntensity={lit ? 0.35 : 0}
                />
              </mesh>
              {overlay && (
                <mesh geometry={m.geometry} raycast={() => null} renderOrder={2}>
                  <meshBasicMaterial
                    map={overlay}
                    transparent
                    depthWrite={false}
                    polygonOffset
                    polygonOffsetFactor={-2}
                    side={THREE.FrontSide}
                  />
                </mesh>
              )}
            </group>
          );
        })}
      </group>
    </Bounds>
  );
}

export function ModelViewer(props: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  return (
    <div className="relative size-full min-h-72 overflow-hidden rounded-xl bg-canvas">
      {props.showLabels && hovered && (
        <span className="pointer-events-none absolute top-3 left-3 z-10 rounded bg-inverse px-2 py-0.5 text-xs text-fg-inverse">
          {hovered}
        </span>
      )}
      <Canvas3D dpr={[1, 2]} camera={{ position: [0, 0.5, 2], fov: 35 }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[2, 3, 2]} intensity={1.4} />
        <Environment resolution={128} frames={1}>
          <Lightformer intensity={2} position={[0, 3, 2]} scale={[6, 2, 1]} />
          <Lightformer intensity={1} position={[0, 1, -4]} scale={[6, 3, 1]} />
        </Environment>
        <Suspense fallback={null}>
          <Model {...props} hovered={hovered} setHovered={setHovered} />
        </Suspense>
        <OrbitControls makeDefault enablePan={false} />
      </Canvas3D>
    </div>
  );
}
