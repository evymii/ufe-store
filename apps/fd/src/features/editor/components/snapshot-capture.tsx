"use client";

import { useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import type { CameraView, ProductConfiguration } from "@ums/shared";

export type ViewSnapshots = Partial<Record<CameraView, string>>;
type Capture = (views: readonly CameraView[], size?: number) => ViewSnapshots;

let capture: Capture | null = null;

/**
 * Renders the garment from the product's camera presets and returns square JPEG data URLs, for
 * the "review before ordering" step. Display only: snapshots are never persisted or sent.
 * Returns {} when the 3D view is not mounted (WebGL unavailable).
 */
export function captureViews(views: readonly CameraView[], size = 480): ViewSnapshots {
  return capture ? capture(views, size) : {};
}

/** Mount inside the editor <Canvas> to make `captureViews` work. */
export function SnapshotCapture({ config }: { config: ProductConfiguration }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const fn: Capture = (views, size = 480) => {
      const canvas = gl.domElement;
      const cam = (camera as THREE.PerspectiveCamera).clone();
      cam.aspect = canvas.width / canvas.height;
      cam.updateProjectionMatrix();
      // Square crop from the centre of the drawing buffer.
      const side = Math.min(canvas.width, canvas.height);
      const sx = (canvas.width - side) / 2;
      const sy = (canvas.height - side) / 2;
      const out = document.createElement("canvas");
      out.width = out.height = size;
      const ctx = out.getContext("2d");
      if (!ctx) return {};
      const result: ViewSnapshots = {};
      for (const view of views) {
        const preset = config.model.cameraPresets[view];
        cam.position.set(...preset.position);
        cam.lookAt(new THREE.Vector3(...preset.target));
        cam.updateMatrixWorld();
        gl.render(scene, cam);
        // Read in the same task as the render: the buffer is not preserved past compositing.
        ctx.fillStyle =
          getComputedStyle(canvas).getPropertyValue("--ufe-bg-canvas").trim() || "white";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(canvas, sx, sy, side, side, 0, 0, size, size);
        result[view] = out.toDataURL("image/jpeg", 0.86);
      }
      invalidate(); // redraw with the real camera
      return result;
    };
    capture = fn;
    return () => {
      if (capture === fn) capture = null;
    };
  }, [gl, scene, camera, invalidate, config.model.cameraPresets]);

  return null;
}
