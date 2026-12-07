"use client";

import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { Canvas3D } from "@/components/three/canvas-3d";
import {
  Bounds,
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  useGLTF,
} from "@react-three/drei";
import type { ProductConfiguration } from "@ums/shared";
import { applyFabricColor, createFabricMaterial } from "@/features/editor/lib/fabric-material";

/**
 * A published configuration's garment with its fabric material. Colours default to the
 * configuration's defaults; `zoneColors` (zone key → colour id) overrides them in place,
 * without re-cloning the model.
 */
export function PreviewModel({
  config,
  zoneColors,
}: {
  config: ProductConfiguration;
  zoneColors?: Record<string, string>;
}) {
  const { scene } = useGLTF(config.model.url);
  const object = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = createFabricMaterial(mesh.material);
      mesh.castShadow = true;
    });
    return clone;
  }, [scene]);

  useEffect(() => {
    const hexByMesh = new Map<string, string>();
    for (const zone of config.zones) {
      const colorId = zoneColors?.[zone.key] ?? zone.defaultColorId;
      const hex = config.colors.find((c) => c.id === colorId)?.hex;
      if (hex) for (const m of zone.meshNames) hexByMesh.set(m, hex);
    }
    object.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh)
        applyFabricColor(
          mesh.material as THREE.MeshPhysicalMaterial,
          hexByMesh.get(mesh.name) ?? null,
        );
    });
  }, [object, config, zoneColors]);

  return <primitive object={object} />;
}

/** Soft studio light shared by the display-only garment stages. */
export function StudioLighting() {
  return (
    <>
      <ambientLight intensity={0.4} />
      <directionalLight position={[2, 3, 2]} intensity={1.5} />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2} position={[0, 3, 2]} scale={[6, 2, 1]} />
        <Lightformer
          intensity={1}
          position={[-4, 1, 0]}
          rotation-y={Math.PI / 2}
          scale={[4, 3, 1]}
        />
        <Lightformer
          intensity={1}
          position={[4, 1, 0]}
          rotation-y={-Math.PI / 2}
          scale={[4, 3, 1]}
        />
      </Environment>
    </>
  );
}

export function ProductPreview3D({
  config,
  zoneColors,
  autoRotate = true,
  controls = true,
}: {
  config: ProductConfiguration;
  zoneColors?: Record<string, string>;
  autoRotate?: boolean;
  /** False for display-only stages (e.g. scroll-driven): no drag, page scroll passes through. */
  controls?: boolean;
}) {
  const front = config.model.cameraPresets.front;
  return (
    <Canvas3D
      dpr={[1, 1.75]}
      camera={{ position: front.position, fov: 30 }}
      // preserveDrawingBuffer lets the Home → Editor page change hold a picture of the garment
      // while the routes swap (see features/studio-transition).
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        preserveDrawingBuffer: true,
      }}
      style={{ touchAction: "pan-y", pointerEvents: controls ? "auto" : "none" }}
    >
      <StudioLighting />
      <Suspense fallback={null}>
        {controls ? (
          <PreviewModel config={config} zoneColors={zoneColors} />
        ) : (
          // Display-only stages vary in aspect ratio, so frame the whole garment to fit.
          <Bounds fit clip margin={1.15}>
            <PreviewModel config={config} zoneColors={zoneColors} />
          </Bounds>
        )}
        <ContactShadows
          position={[0, -0.08, 0]}
          opacity={0.3}
          scale={2.4}
          blur={2.4}
          far={1.2}
          frames={1}
        />
      </Suspense>
      <OrbitControls
        enabled={controls}
        target={front.target}
        enablePan={false}
        enableZoom={false}
        autoRotate={autoRotate}
        autoRotateSpeed={1.2}
        minPolarAngle={Math.PI * 0.35}
        maxPolarAngle={Math.PI * 0.6}
      />
    </Canvas3D>
  );
}
