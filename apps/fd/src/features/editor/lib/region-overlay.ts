import * as THREE from "three";
import type { ConfiguredRegion } from "@ums/shared";

/**
 * Builds a transparent texture that highlights placement regions in a mesh's UV space.
 * Canvas Y runs top-down while V runs bottom-up, hence the flip.
 */
export function createRegionOverlayTexture(
  regions: Pick<ConfiguredRegion, "uvMin" | "uvMax">[],
  size = 512,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  for (const r of regions) {
    const x = r.uvMin[0] * size;
    const y = (1 - r.uvMax[1]) * size;
    const w = (r.uvMax[0] - r.uvMin[0]) * size;
    const h = (r.uvMax[1] - r.uvMin[1]) * size;
    ctx.fillStyle = "rgba(79, 140, 255, 0.16)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(79, 140, 255, 0.9)";
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
