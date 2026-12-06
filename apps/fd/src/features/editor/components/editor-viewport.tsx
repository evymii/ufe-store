"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas3D } from "@/components/three/canvas-3d";
import {
  CameraControls,
  ContactShadows,
  Environment,
  Lightformer,
  useProgress,
} from "@react-three/drei";
import type { CameraControls as CameraControlsImpl } from "@react-three/drei";
import type { CameraView, ProductConfiguration } from "@ums/shared";
import { t } from "@/i18n";
import { useDragStore, useEditorStore, useViewStore } from "../state/editor-store";
import { Garment } from "./garment";
import { SnapshotCapture } from "./snapshot-capture";

/** DOM overlay (outside the Canvas) driven by the global three.js loading manager. */
function LoadingOverlay() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="type-body-s flex flex-col items-center gap-3 text-fg-secondary">
        <div className="h-1 w-40 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
        </div>
        {t.editor.loadingModel(Math.round(progress))}
      </div>
    </div>
  );
}

function CameraRig({ config }: { config: ProductConfiguration }) {
  const ref = useRef<CameraControlsImpl>(null);
  const request = useEditorStore((s) => s.cameraRequest);
  const dragging = useEditorStore((s) => s.interaction.mode === "dragging");

  const goTo = (view: CameraView, animate: boolean) => {
    const preset = config.model.cameraPresets[view];
    void ref.current?.setLookAt(...preset.position, ...preset.target, animate);
  };

  useEffect(() => {
    goTo("front", false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.model.url]);

  useEffect(() => {
    if (request) goTo(request.view, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const front = config.model.cameraPresets.front;
  const distance = Math.hypot(
    ...(front.position.map((p, i) => p - front.target[i]!) as [number, number, number]),
  );

  // Zoom buttons dolly the camera; any dolly (wheel, pinch) reports the level back.
  const zoomRequest = useViewStore((s) => s.zoomRequest);
  useEffect(() => {
    const c = ref.current;
    if (!c || !zoomRequest) return;
    if (zoomRequest.action === "reset") void c.dollyTo(distance, true);
    else void c.dolly((zoomRequest.action === "in" ? 0.2 : -0.2) * c.distance, true);
  }, [zoomRequest, distance]);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const report = () => useViewStore.getState().setZoom(distance / c.distance);
    c.addEventListener("update", report);
    return () => c.removeEventListener("update", report);
  }, [distance]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      enabled={!dragging}
      minDistance={distance * 0.35}
      maxDistance={distance * 1.6}
      maxPolarAngle={Math.PI * 0.85}
      minPolarAngle={Math.PI * 0.15}
      dollyToCursor
      smoothTime={0.35}
    />
  );
}

/** Ends drags that finish outside the garment (pointer released over empty space or UI). */
function useGlobalDragRelease() {
  useEffect(() => {
    const onUp = () => {
      const state = useEditorStore.getState();
      if (state.interaction.mode !== "dragging") return;
      const { hit, valid } = useDragStore.getState();
      state.endDrag(valid ? hit : null);
      useDragStore.getState().setHit(null, false);
    };
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);
}

export function EditorViewport({ config }: { config: ProductConfiguration }) {
  const doc = useEditorStore((s) => s.doc);
  const placing = useEditorStore((s) => s.interaction.mode === "placing");
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  useGlobalDragRelease();

  const front = config.model.cameraPresets.front;

  return (
    <div
      className={`relative h-full w-full ${placing ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
    >
      <Canvas3D
        key={canvasKey}
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ position: front.position, fov: 32, near: 0.05, far: 50 }}
        gl={{ antialias: true, preserveDrawingBuffer: false, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          const canvas = gl.domElement;
          canvas.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvas.addEventListener("webglcontextrestored", () => {
            setContextLost(false);
            setCanvasKey((k) => k + 1);
          });
        }}
        style={{ touchAction: "none" }}
        data-testid="editor-canvas"
      >
        <ambientLight intensity={0.35} />
        <directionalLight
          position={[2, 3, 2]}
          intensity={1.6}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.025}
        />
        <directionalLight position={[-2.5, 1.8, -2.5]} intensity={1.1} />
        {/* Local studio environment — no network HDR fetch. */}
        <Environment resolution={256} frames={1}>
          <Lightformer intensity={2} position={[0, 3, 2]} scale={[6, 2, 1]} />
          <Lightformer
            intensity={1.2}
            position={[-4, 1, 0]}
            rotation-y={Math.PI / 2}
            scale={[4, 3, 1]}
          />
          <Lightformer
            intensity={1.2}
            position={[4, 1, 0]}
            rotation-y={-Math.PI / 2}
            scale={[4, 3, 1]}
          />
          <Lightformer intensity={1.3} position={[0, 1, -4]} scale={[6, 3, 1]} />
        </Environment>
        <Suspense fallback={null}>
          {doc && <Garment config={config} doc={doc} />}
          <ContactShadows
            position={[0, -0.08, 0]}
            opacity={0.35}
            scale={2.4}
            blur={2.6}
            far={1.2}
            frames={1}
          />
        </Suspense>
        <CameraRig config={config} />
        <SnapshotCapture config={config} />
      </Canvas3D>
      <LoadingOverlay />
      {contextLost && (
        <div className="type-body-s absolute inset-0 flex items-center justify-center bg-surface/80 text-fg-secondary">
          {t.editor.restoring}
        </div>
      )}
    </div>
  );
}
