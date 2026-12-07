import { zipSync } from "fflate";
import type { CameraView } from "@ums/shared";

/** The sides every export captures, in this order. */
export const EXPORT_VIEWS: readonly CameraView[] = ["front", "back", "left", "right"];
/** Side length of each exported image, in pixels. */
export const EXPORT_IMAGE_SIZE = 1200;

/** "Миний UFE Hoodie!" → "Миний-UFE-Hoodie": letters and digits of any script, dashes between. */
export function exportBaseName(name: string): string {
  return (
    name
      .normalize("NFC")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "design"
  );
}

function dataUrlBytes(url: string): Uint8Array {
  const base64 = url.slice(url.indexOf(",") + 1);
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * One ZIP for a design (named `<design name>.zip` by the caller): `design.glb` (the 3D product
 * with its colours, logos and text) and `front.png`, `back.png`, `left.png`, `right.png`. Entry
 * names stay ASCII so every unzip tool reads them. Images are stored, not deflated (PNG already
 * is).
 */
export function buildDesignZip(
  glb: ArrayBuffer,
  views: Partial<Record<CameraView, string>>,
): Uint8Array {
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    "design.glb": new Uint8Array(glb),
  };
  for (const view of EXPORT_VIEWS) {
    const url = views[view];
    if (url) files[`${view}.png`] = [dataUrlBytes(url), { level: 0 }];
  }
  return zipSync(files);
}
