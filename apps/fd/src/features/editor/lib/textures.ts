import * as THREE from "three";
import type { ConfiguredFont, TextAlign } from "@ums/shared";

/**
 * Texture creation for logos and text, with reference-counted caching so identical artwork is
 * uploaded to the GPU once and disposed when the last user releases it.
 */

interface Entry {
  promise: Promise<SizedTexture>;
  refs: number;
  texture?: THREE.Texture;
}

export interface SizedTexture {
  texture: THREE.Texture;
  /** width / height */
  aspect: number;
  /** For text: height of the canvas expressed in em units (lines × lineHeight + padding). */
  heightEm?: number;
}

const cache = new Map<string, Entry>();

export function acquireTexture(
  key: string,
  factory: () => Promise<SizedTexture>,
): Promise<SizedTexture> {
  let entry = cache.get(key);
  if (!entry) {
    const created: Entry = { refs: 0, promise: factory() };
    created.promise.then((t) => (created.texture = t.texture)).catch(() => cache.delete(key));
    cache.set(key, created);
    entry = created;
  }
  entry.refs++;
  return entry.promise;
}

export function releaseTexture(key: string) {
  const entry = cache.get(key);
  if (!entry) return;
  entry.refs--;
  if (entry.refs <= 0) {
    cache.delete(key);
    if (entry.texture) entry.texture.dispose();
    else entry.promise.then((t) => t.texture.dispose()).catch(() => undefined);
  }
}

/** Number of live cached textures (exposed for debugging/tests). */
export const textureCacheSize = () => cache.size;

const MAX_LOGO_PX = 1024;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image ${url}`));
    img.src = url;
  });
}

function finishTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Rasterises a logo (SVG or PNG) to a canvas texture at a crisp resolution. */
export async function createLogoTexture(url: string, aspectHint: number): Promise<SizedTexture> {
  const img = await loadImage(url);
  // The server measured the artwork at upload; browsers disagree on the natural size of SVGs
  // without explicit width/height, so the stored ratio wins.
  const aspect =
    Number.isFinite(aspectHint) && aspectHint > 0
      ? aspectHint
      : img.naturalWidth && img.naturalHeight
        ? img.naturalWidth / img.naturalHeight
        : 1;
  const w = aspect >= 1 ? MAX_LOGO_PX : Math.round(MAX_LOGO_PX * aspect);
  const h = aspect >= 1 ? Math.round(MAX_LOGO_PX / aspect) : MAX_LOGO_PX;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  ctx.drawImage(img, 0, 0, w, h);
  return { texture: finishTexture(canvas), aspect };
}

/* ----------------------------------------------------------------------------------------------
 * Fonts
 * --------------------------------------------------------------------------------------------*/

const fontLoads = new Map<string, Promise<string>>();

/** CSS family name used for a platform font (namespaced to avoid clashing with page fonts). */
export const fontFamilyName = (font: Pick<ConfiguredFont, "id">) => `ums-font-${font.id}`;

/** Loads a font file via the FontFace API. Must resolve before text is rasterised. */
export function loadFont(font: ConfiguredFont): Promise<string> {
  let p = fontLoads.get(font.id);
  if (!p) {
    const family = fontFamilyName(font);
    const face = new FontFace(family, `url(${JSON.stringify(font.url)})`, {
      weight: String(font.weight),
      style: font.style,
      display: "block",
    });
    p = face.load().then((loaded) => {
      document.fonts.add(loaded);
      return family;
    });
    p.catch(() => fontLoads.delete(font.id));
    fontLoads.set(font.id, p);
  }
  return p;
}

/* ----------------------------------------------------------------------------------------------
 * Text
 * --------------------------------------------------------------------------------------------*/

export interface TextSpec {
  text: string;
  font: ConfiguredFont;
  letterSpacing: number;
  lineHeight: number;
  align: TextAlign;
}

const FONT_PX = 160;
const PAD_EM = 0.15;

export const textKey = (s: TextSpec) =>
  `text|${s.font.id}|${s.letterSpacing}|${s.lineHeight}|${s.align}|${s.text}`;

/**
 * Renders text white-on-transparent; colour is applied by the material so a colour change does
 * not require a new texture.
 */
export async function createTextTexture(spec: TextSpec): Promise<SizedTexture> {
  const family = await loadFont(spec.font);
  const lines = spec.text.split("\n");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  const fontCss = `${spec.font.style} ${spec.font.weight} ${FONT_PX}px "${family}"`;
  // Native canvas letterSpacing (Chrome 99+, Safari 17+); otherwise glyphs are placed manually.
  const nativeSpacing: boolean = "letterSpacing" in ctx;
  const setSpacing = (px: number) => {
    if (nativeSpacing)
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`;
  };
  const spacingPx = spec.letterSpacing * FONT_PX;

  const measure = (line: string) => {
    ctx.font = fontCss;
    if (nativeSpacing) {
      setSpacing(spacingPx);
      // Trailing spacing after the last glyph is not visible; remove it from the width.
      return Math.max(0, ctx.measureText(line).width - spacingPx);
    }
    return [...line].reduce((w, ch) => w + ctx.measureText(ch).width + spacingPx, 0) - spacingPx;
  };

  const widths = lines.map(measure);
  const pad = PAD_EM * FONT_PX;
  const lineH = spec.lineHeight * FONT_PX;
  const width = Math.ceil(Math.max(1, ...widths) + pad * 2);
  const height = Math.ceil(lines.length * lineH + pad * 2);
  // Keep within GPU-friendly bounds.
  const scale = Math.min(1, 4096 / Math.max(width, height));
  canvas.width = Math.max(2, Math.round(width * scale));
  canvas.height = Math.max(2, Math.round(height * scale));

  ctx.scale(scale, scale);
  ctx.font = fontCss;
  setSpacing(spacingPx);
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => {
    const w = widths[i]!;
    const x =
      spec.align === "left" ? pad : spec.align === "right" ? width - pad - w : (width - w) / 2;
    const y = pad + lineH * (i + 0.5);
    if (nativeSpacing) ctx.fillText(line, x, y);
    else {
      let cx = x;
      for (const ch of line) {
        ctx.fillText(ch, cx, y);
        cx += ctx.measureText(ch).width + spacingPx;
      }
    }
  });

  return { texture: finishTexture(canvas), aspect: width / height, heightEm: height / FONT_PX };
}
