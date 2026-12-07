"use client";

import { useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { CameraView, ProductConfiguration } from "@ums/shared";

export type ViewSnapshots = Partial<Record<CameraView, string>>;
type ImageType = "image/jpeg" | "image/png";
type Capture = (views: readonly CameraView[], size: number, type: ImageType) => ViewSnapshots;

let capture: Capture | null = null;
let exportScene: (() => Promise<ArrayBuffer>) | null = null;

/**
 * Renders the garment from the product's camera presets and returns square image data URLs
 * (JPEG for the "review before ordering" step, PNG for exports). Never persisted or sent.
 * Returns {} when the 3D view is not mounted (WebGL unavailable).
 */
export function captureViews(
  views: readonly CameraView[],
  size = 480,
  type: ImageType = "image/jpeg",
): ViewSnapshots {
  return capture ? capture(views, size, type) : {};
}

/**
 * The product as it looks in the editor (part colours, visible logos and text) as a binary
 * glTF; null when the 3D view is not mounted. Clear the selection first: its frame is a decal.
 */
export async function exportDesignGlb(): Promise<ArrayBuffer | null> {
  return exportScene ? exportScene() : null;
}

/**
 * Hides everything but the product meshes and their placed decals (lights, shadows, region
 * overlays, selection frame, placement ghost) while `run` exports; restores afterwards.
 */
async function withOnlyDesign<T>(scene: THREE.Scene, run: () => Promise<T>): Promise<T> {
  const parts: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (o.userData.garment) parts.push(o);
  });
  const keep = new Set<THREE.Object3D>();
  for (const part of parts) {
    for (let o: THREE.Object3D | null = part; o; o = o.parent) keep.add(o);
    part.traverse((child) => {
      if (child === part || typeof child.userData.elementId === "string") keep.add(child);
    });
  }
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!keep.has(o) && o.visible) {
      o.visible = false;
      hidden.push(o);
    }
  });
  try {
    return await run();
  } finally {
    for (const o of hidden) o.visible = true;
  }
}

/** Mount inside the editor <Canvas> to make `captureViews` and `exportDesignGlb` work. */
export function SnapshotCapture({ config }: { config: ProductConfiguration }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const fn: Capture = (views, size, type) => {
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
        result[view] = out.toDataURL(type, 0.86);
      }
      invalidate(); // redraw with the real camera
      return result;
    };
    capture = fn;
    const glb = () =>
      withOnlyDesign(scene, async () => {
        const out = await new GLTFExporter().parseAsync(scene, {
          binary: true,
          onlyVisible: true,
          maxTextureSize: 2048,
        });
        return out as ArrayBuffer;
      });
    exportScene = glb;
    return () => {
      if (capture === fn) capture = null;
      if (exportScene === glb) exportScene = null;
    };
  }, [gl, scene, camera, invalidate, config.model.cameraPresets]);

  return null;
}
