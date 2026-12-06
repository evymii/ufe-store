import { createHash } from "node:crypto";
import { imageSize } from "image-size";
import { Prisma, type Asset } from "@prisma/client";
import type { AssetDto, AssetKind } from "@ums/shared";
import { prisma } from "../../config/prisma";
import { storage } from "../../storage/storage";
import { AppError } from "../../utils/errors";

interface DetectedFile {
  mimeType: string;
  ext: string;
  width?: number;
  height?: number;
  /** Normalised file contents, when they differ from the upload (e.g. SVG intrinsic size). */
  buffer?: Buffer;
}

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  bytes.every((b, i) => buf[offset + i] === b);
const ascii = (buf: Buffer, start: number, end: number) =>
  buf.subarray(start, end).toString("latin1");

/** Decodes numeric character references so `&#106;avascript:` cannot dodge the checks below. */
const safeCodePoint = (n: number) =>
  Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "\uFFFD";
const decodeCharRefs = (s: string) =>
  s
    .replace(/&#x0*([0-9a-f]{1,6});?/gi, (_, h: string) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#0*(\d{1,7});?/g, (_, d: string) => safeCodePoint(Number(d)));

/** Strips the prolog (BOM, XML declaration, comments, doctype) so the root element can be checked. */
const stripProlog = (s: string) =>
  s
    .replace(/^\uFEFF/, "")
    .replace(/^\s*<\?xml[^>]*\?>/i, "")
    .replace(/^(?:\s*<!--[\s\S]*?-->|\s*<!doctype[^>[]*>)*/gi, "")
    .trimStart();

/**
 * Rejects SVGs that could execute script or load external resources. Logos are only ever rendered
 * through <img>/canvas (where SVG script never runs) and are served with a sandboxing CSP, so this
 * is defence in depth — but an allow-list for references keeps the stored artwork self-contained.
 */
export function assertSafeSvg(svg: string) {
  const lowered = decodeCharRefs(svg).toLowerCase();
  // Collapse whitespace/control characters so "java\tscript:" is caught too.
  // eslint-disable-next-line no-control-regex -- stripping control characters is the point
  const compact = lowered.replace(/[\s\u0000-\u001f]+/g, "");
  const forbidden: [RegExp, string, string?][] = [
    [/<script[\s>/]/, "script elements"],
    [/<foreignobject[\s>/]/, "foreignObject elements"],
    [/[\s/"']on[a-z]+\s*=/, "event handler attributes"],
    [/javascript:|vbscript:/, "javascript: URLs", "compact"],
    [/<!entity|<!attlist|<!element|<!doctype[^>]*\[/, "DTD declarations"],
    [/<\?xml-stylesheet/, "stylesheet processing instructions"],
    [/<iframe|<embed|<object/, "embedded content"],
    [/@import/, "CSS imports"],
    [/url\(\s*["']?\s*(?![\s"'#])/, "external CSS url() references"],
    [/<(?:animate|set)\b[^>]*attributename\s*=\s*["']?(?:xlink:)?href/, "animated links"],
  ];
  for (const [re, label, mode] of forbidden) {
    if (re.test(mode === "compact" ? compact : lowered))
      throw AppError.badRequest(`SVG contains disallowed ${label}`);
  }
  // href / xlink:href may only point at an in-document fragment or an embedded raster image.
  for (const m of lowered.matchAll(/(?:xlink:)?href\s*=\s*(["'])([\s\S]*?)\1/g)) {
    const value = m[2]!.trim();
    if (!value.startsWith("#") && !/^data:image\/(?:png|jpe?g|gif|webp);base64,/.test(value))
      throw AppError.badRequest("SVG contains disallowed external references");
  }
  if (!/^<svg[\s>]/.test(stripProlog(lowered)))
    throw AppError.badRequest("File is not a valid SVG (the root element must be <svg>)");
}

/**
 * Gives a viewBox-only SVG explicit width/height. Without an intrinsic size some browsers
 * (notably Firefox) report 0×0 for the image and draw nothing to canvas, so the logo would be
 * invisible in the editor.
 */
export function ensureSvgIntrinsicSize(svg: string, width: number, height: number): string {
  const m = /<svg\b[^>]*>/i.exec(svg);
  if (!m) return svg;
  const tag = m[0];
  const hasAbs = (attr: string) =>
    new RegExp(`\\s${attr}\\s*=\\s*["']\\s*[\\d.]+(?:px)?\\s*["']`, "i").test(tag);
  if (hasAbs("width") && hasAbs("height")) return svg;
  const cleaned = tag
    .replace(/\s(?:width|height)\s*=\s*(["'])[^"']*\1/gi, "")
    .replace(/^<svg\b/i, `<svg width="${width}" height="${height}"`);
  return svg.slice(0, m.index) + cleaned + svg.slice(m.index + tag.length);
}

/** Raster logos larger than this are a decode/memory hazard in the browser editor. */
export const LOGO_MAX_PX = 8192;
/** Raster logos smaller than this cannot print acceptably at any supported size. */
export const LOGO_MIN_PX = 64;
/** Extremely thin artwork cannot be placed sensibly inside a placement region. */
export const LOGO_MAX_ASPECT = 12;

/** Identifies the file by content (never trusting the client-supplied MIME type). */
export function detectFile(kind: AssetKind, buf: Buffer): DetectedFile {
  const fail = (msg: string): never => {
    throw AppError.badRequest(msg);
  };
  if (buf.length < 12) fail("File is empty or truncated");

  switch (kind) {
    case "MODEL": {
      if (ascii(buf, 0, 4) !== "glTF" || buf.readUInt32LE(4) !== 2)
        fail("File is not a glTF 2.0 binary (.glb)");
      return { mimeType: "model/gltf-binary", ext: ".glb" };
    }
    case "FONT": {
      const sig = ascii(buf, 0, 4);
      if (sig === "wOF2") return { mimeType: "font/woff2", ext: ".woff2" };
      if (sig === "wOFF") return { mimeType: "font/woff", ext: ".woff" };
      if (sig === "OTTO") return { mimeType: "font/otf", ext: ".otf" };
      if (startsWith(buf, [0, 1, 0, 0]) || sig === "true")
        return { mimeType: "font/ttf", ext: ".ttf" };
      return fail("File is not a supported font (WOFF2, WOFF, TTF, OTF)");
    }
    case "LOGO":
    case "IMAGE": {
      let detected: DetectedFile | null = null;
      if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47]))
        detected = { mimeType: "image/png", ext: ".png" };
      else if (kind === "IMAGE" && startsWith(buf, [0xff, 0xd8, 0xff]))
        detected = { mimeType: "image/jpeg", ext: ".jpg" };
      else if (kind === "IMAGE" && ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 12) === "WEBP")
        detected = { mimeType: "image/webp", ext: ".webp" };
      else if (kind === "LOGO") {
        if (buf.includes(0)) fail("Logo must be an SVG or PNG");
        assertSafeSvg(buf.toString("utf8"));
        detected = { mimeType: "image/svg+xml", ext: ".svg" };
      }
      if (!detected)
        return fail(
          kind === "LOGO" ? "Logo must be an SVG or PNG" : "Image must be PNG, JPEG or WebP",
        );
      try {
        const size = imageSize(buf);
        detected.width = size.width;
        detected.height = size.height;
      } catch {
        fail("Could not read image dimensions");
      }
      if (!detected.width || !detected.height)
        fail("Image has no intrinsic size (set width/height or viewBox)");
      if (kind === "LOGO") {
        const w = detected.width!;
        const h = detected.height!;
        if (Math.max(w / h, h / w) > LOGO_MAX_ASPECT)
          fail(`Logo is too narrow (aspect ratio must be within ${LOGO_MAX_ASPECT}:1)`);
        if (detected.mimeType === "image/png") {
          if (Math.max(w, h) > LOGO_MAX_PX)
            fail(`PNG logos may be at most ${LOGO_MAX_PX}px on the longest side`);
          if (Math.max(w, h) < LOGO_MIN_PX)
            fail(`PNG logo is too small (at least ${LOGO_MIN_PX}px on the longest side)`);
        } else {
          const text = buf.toString("utf8");
          const normalised = ensureSvgIntrinsicSize(text, Math.round(w), Math.round(h));
          if (normalised !== text) detected.buffer = Buffer.from(normalised, "utf8");
        }
      }
      return detected;
    }
  }
}

/**
 * Stores an uploaded file content-addressed by its SHA-256 and records an Asset row.
 * Assets are immutable: "replacing" a logo/font/model creates a new asset and repoints the
 * owning record, so historical designs keep resolving the old file.
 */
export async function storeAsset(params: {
  kind: AssetKind;
  buffer: Buffer;
  originalName: string;
  userId?: string;
}): Promise<Asset> {
  const detected = detectFile(params.kind, params.buffer);
  const buffer = detected.buffer ?? params.buffer;
  const checksum = createHash("sha256").update(buffer).digest("hex");
  const storageKey = `${params.kind.toLowerCase()}s/${checksum.slice(0, 2)}/${checksum}${detected.ext}`;

  // Content-addressed: the same bytes always map to the same key. Restore the file if a row
  // outlived it (storage reset, restored database) before reusing the row.
  if (!(await storage.exists(storageKey))) {
    await storage.put(storageKey, buffer, detected.mimeType);
  }
  const existing = await prisma.asset.findUnique({ where: { storageKey } });
  if (existing) return existing;

  try {
    return await prisma.asset.create({
      data: {
        kind: params.kind,
        storageKey,
        mimeType: detected.mimeType,
        sizeBytes: buffer.length,
        checksum,
        originalName: params.originalName.slice(0, 200),
        width: detected.width ?? null,
        height: detected.height ?? null,
        createdById: params.userId ?? null,
      },
    });
  } catch (err) {
    // Two concurrent uploads of the same file: the other request created the row first.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const row = await prisma.asset.findUnique({ where: { storageKey } });
      if (row) return row;
    }
    throw err;
  }
}

export function toAssetDto(asset: Asset): AssetDto {
  return {
    id: asset.id,
    url: storage.publicUrl(asset.storageKey),
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    originalName: asset.originalName,
  };
}

export const assetUrl = (asset: Pick<Asset, "storageKey">) => storage.publicUrl(asset.storageKey);
