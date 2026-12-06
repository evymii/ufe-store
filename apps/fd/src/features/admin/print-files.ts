import type { DesignDocument, DesignElement, ProductConfiguration } from "@ums/shared";
import { rasterizeLogo, rasterizeText } from "@/features/editor/lib/textures";

/**
 * Print-ready artwork for one ordered design: every visible element as a transparent PNG at its
 * real printed size and 300 DPI, in its ordered colour. Rendered with the same rasterisers the
 * editor uses, so the file matches what the buyer saw. Position, rotation and region come from
 * the design spec shown next to the files.
 */
export const PRINT_DPI = 300;
const PX_PER_CM = PRINT_DPI / 2.54;
/** Chrome/Safari canvases fail above ~16k px per side. */
const MAX_PX = 12_000;

export interface PrintFile {
  fileName: string;
  blob: Blob;
  widthCm: number;
  heightCm: number;
  /** The uploaded artwork has fewer pixels than the print needs (it was enlarged). */
  upscaled: boolean;
}

/* PNG metadata ---------------------------------------------------------------------------------*/

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/**
 * Returns the PNG with a `pHYs` chunk declaring `dpi`, so print software opens it at its real
 * size (canvas exports say 72 DPI otherwise). Any existing pHYs chunk is replaced.
 */
export function setPngDpi(png: Uint8Array, dpi: number): Uint8Array {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const chunks: Uint8Array[] = [png.subarray(0, 8)];
  let offset = 8;
  while (offset + 8 <= png.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    if (type !== "pHYs") chunks.push(png.subarray(offset, end));
    if (type === "IHDR") {
      const ppm = Math.round(dpi / 0.0254);
      const chunk = new Uint8Array(21);
      const v = new DataView(chunk.buffer);
      v.setUint32(0, 9);
      chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
      v.setUint32(8, ppm);
      v.setUint32(12, ppm);
      chunk[16] = 1; // unit: metre
      v.setUint32(17, crc32(chunk.subarray(4, 17)));
      chunks.push(chunk);
    }
    offset = end;
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

function hexFor(config: ProductConfiguration, colorId: string | null | undefined) {
  return colorId ? config.colors.find((c) => c.id === colorId)?.hex : undefined;
}

/** Applies a solid colour to monochrome artwork (keeps its alpha) and the element opacity. */
function finish(source: HTMLCanvasElement, tint: string | undefined, opacity: number) {
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  ctx.drawImage(source, 0, 0);
  if (tint) {
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.globalCompositeOperation = "source-over";
  }
  if (opacity < 1) {
    const faded = document.createElement("canvas");
    faded.width = out.width;
    faded.height = out.height;
    const f = faded.getContext("2d")!;
    f.globalAlpha = opacity;
    f.drawImage(out, 0, 0);
    return faded;
  }
  return out;
}

const toBlob = async (canvas: HTMLCanvasElement) => {
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png"),
  );
  const bytes = setPngDpi(new Uint8Array(await png.arrayBuffer()), PRINT_DPI);
  return new Blob([bytes as BlobPart], { type: "image/png" });
};

const cm = (v: number) => Math.round(v * 10) / 10;

export async function renderPrintFile(
  el: DesignElement,
  index: number,
  config: ProductConfiguration,
  prefix: string,
): Promise<PrintFile> {
  const region = config.regions.find((r) => r.id === el.regionId)?.key ?? "region";
  if (el.type === "logo") {
    const logo = config.logos.find((l) => l.id === el.logoId);
    if (!logo) throw new Error("Logo is no longer in this configuration");
    const widthPx = Math.min(MAX_PX, Math.round(el.widthCm * PX_PER_CM));
    const longEdge = logo.aspectRatio >= 1 ? widthPx : Math.round(widthPx / logo.aspectRatio);
    const { canvas, aspect, sourceWidth } = await rasterizeLogo(
      logo.url,
      logo.aspectRatio,
      longEdge,
    );
    const tint = logo.tintable ? hexFor(config, el.tintColorId) : undefined;
    const out = finish(canvas, tint, el.opacity);
    const heightCm = el.widthCm / aspect;
    return {
      fileName: `${prefix}-${index + 1}-${region}-logo-${cm(el.widthCm)}x${cm(heightCm)}cm.png`,
      blob: await toBlob(out),
      widthCm: el.widthCm,
      heightCm,
      upscaled: sourceWidth < widthPx * 0.9,
    };
  }
  const font = config.fonts.find((f) => f.id === el.fontId);
  if (!font) throw new Error("Font is no longer in this configuration");
  const { canvas, aspect, heightEm } = await rasterizeText(
    {
      text: el.text,
      font,
      letterSpacing: el.letterSpacing,
      lineHeight: el.lineHeight,
      align: el.align,
    },
    el.sizeCm * PX_PER_CM,
    hexFor(config, el.colorId) ?? "#000000",
    MAX_PX,
  );
  const heightCm = heightEm * el.sizeCm;
  const widthCm = heightCm * aspect;
  return {
    fileName: `${prefix}-${index + 1}-${region}-text-${cm(widthCm)}x${cm(heightCm)}cm.png`,
    blob: await toBlob(finish(canvas, undefined, el.opacity)),
    widthCm,
    heightCm,
    upscaled: false,
  };
}

/** The elements that will actually be printed, with their position in the design. */
export const printableElements = (doc: DesignDocument) =>
  doc.elements.map((el, index) => ({ el, index })).filter(({ el }) => !el.hidden);

/** Saves a generated or fetched file through the browser. */
export function download(file: { blob: Blob; fileName: string }) {
  const url = URL.createObjectURL(file.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
