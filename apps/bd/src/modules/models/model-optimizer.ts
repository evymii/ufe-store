import { PropertyType, type Document, type Texture } from "@gltf-transform/core";
import { cloneDocument, dedup, prune, textureCompress } from "@gltf-transform/functions";
import sharp from "sharp";
import type { ModelOptimizationReport } from "@ums/shared";
import { getGltfIO, MODEL_LIMITS } from "./model-validator";

/**
 * Turns an uploaded garment GLB into two files:
 *
 *  - **Master** (archived, private): lossless. Alternative colourways (KHR_materials_variants),
 *    unused and duplicate data are removed; PNG images become lossless WebP — the same pixels,
 *    roughly half the bytes. JPEG/WebP images are kept byte-for-byte (re-encoding lossy images
 *    would only lose detail). Geometry is untouched.
 *  - **Web copy** (served to customers): encoded at the best level in WEB_LEVELS that fits the
 *    public storage's per-file limit. Normal maps (stitching, seams) get the gentlest encoding —
 *    lossy artefacts there show up as blotchy lighting; colour images are WebP at a visually
 *    lossless quality. Images above the editor's texture limit are scaled down to it.
 *
 * Appearance-changing preparation (scale, mesh renames, tintable base colours) stays in the
 * `prepare:model` script; this step never changes how the garment looks beyond the web copy's
 * image encoding.
 *
 * Lossless caveat: RGB under fully transparent pixels may change (invisible), and 16-bit PNGs
 * are stored as 8-bit — what WebGL samples anyway.
 */

type NormalEncoding = ModelOptimizationReport["webNormalMaps"];

/** Web-copy encodings, best first; the first whose result fits the storage limit is used. */
export const WEB_LEVELS: readonly { normals: NormalEncoding; colour: number }[] = [
  { normals: "lossless", colour: 90 },
  { normals: "near-lossless", colour: 90 },
  { normals: "webp-95", colour: 90 },
  { normals: "webp-95", colour: 85 },
  { normals: "webp-90", colour: 80 },
];

const MAX_TEXTURE = MODEL_LIMITS.maxTextureSize;
const NORMAL_SLOT = /^normalTexture$/;
const OTHER_SLOTS = /^(?!normalTexture$).*$/;
/** textureCompress matches `formats` against the full MIME type. */
const PNG = /^image\/png$/;

/**
 * Conservative clean-up: identical images and data buffers are merged, unreferenced ones
 * dropped. Meshes are never merged (the editor finds zones by mesh name), and every vertex
 * attribute stays — UVs without a texture still place prints.
 */
const CLEAN_UP = [
  dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE] }),
  dedup({ propertyTypes: [PropertyType.MATERIAL], keepUniqueNames: true }),
  prune({ keepLeaves: true, keepAttributes: true, keepSolidTextures: true }),
];

export interface OptimizedModel {
  master: Uint8Array;
  web: Uint8Array;
  report: ModelOptimizationReport;
}

const isPng = (t: Texture) => t.getMimeType() === "image/png";
const tooLarge = (t: Texture) => Math.max(...(t.getSize() ?? [0, 0])) > MAX_TEXTURE;

const normalOptions = (e: NormalEncoding) =>
  e === "lossless"
    ? { lossless: true }
    : e === "near-lossless"
      ? // For near-lossless WebP, quality is the preprocessing strength (lower = smaller).
        { nearLossless: true, quality: 60 }
      : { quality: Number(e.slice("webp-".length)) };

/** Scales non-PNG images above the limit down in their own format (PNGs resize on conversion). */
async function downscaleOthers(doc: Document, quality: number) {
  for (const t of doc.getRoot().listTextures()) {
    const image = t.getImage();
    if (!image || isPng(t) || !tooLarge(t)) continue;
    const resized = sharp(Buffer.from(image)).resize(MAX_TEXTURE, MAX_TEXTURE, {
      fit: "inside",
      withoutEnlargement: true,
    });
    const out =
      t.getMimeType() === "image/webp"
        ? resized.webp({ quality })
        : resized.jpeg({ quality, mozjpeg: true });
    t.setImage(new Uint8Array(await out.toBuffer()));
  }
}

/**
 * Drops `extras` (authoring-tool metadata the viewer never reads; some exporters write
 * megabytes of it per mesh) from the web copy. The master keeps them.
 */
function stripExtras(doc: Document) {
  const root = doc.getRoot();
  const props = [
    root,
    ...root.listScenes(),
    ...root.listNodes(),
    ...root.listMeshes(),
    ...root.listMeshes().flatMap((m) => m.listPrimitives()),
    ...root.listMaterials(),
    ...root.listTextures(),
    ...root.listAccessors(),
  ];
  for (const p of props) p.setExtras({});
}

async function encodeWeb(clean: Document, level: (typeof WEB_LEVELS)[number]) {
  const doc = cloneDocument(clean);
  stripExtras(doc);
  const resize: [number, number] = [MAX_TEXTURE, MAX_TEXTURE];
  await doc.transform(
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      formats: PNG,
      slots: NORMAL_SLOT,
      resize,
      ...normalOptions(level.normals),
    }),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      formats: PNG,
      slots: OTHER_SLOTS,
      quality: level.colour,
      resize,
    }),
  );
  await downscaleOthers(doc, level.colour);
  return (await getGltfIO()).writeBinary(doc);
}

/**
 * @param maxWebBytes the public storage's per-file limit (null: none). When even the last level
 *   does not fit, the smallest copy is returned; the caller reports it.
 */
export async function optimizeGlb(
  input: Uint8Array,
  maxWebBytes: number | null = null,
): Promise<OptimizedModel> {
  const io = await getGltfIO();
  const doc = await io.readBinary(input);
  const root = doc.getRoot();
  const texturesBefore = root.listTextures().length;
  const materialsBefore = root.listMaterials().length;

  // Shared clean-up (lossless): colourways, then unused and duplicate data.
  for (const ext of root.listExtensionsUsed())
    if (ext.extensionName === "KHR_materials_variants") ext.dispose();
  await doc.transform(...CLEAN_UP);

  const pngs = root.listTextures().filter(isPng);
  const normalMaps = new Set(
    root
      .listMaterials()
      .map((m) => m.getNormalTexture())
      .filter((t): t is Texture => !!t && isPng(t)),
  );
  const imagesDownscaled = root.listTextures().filter(tooLarge).length;

  // Master: lossless WebP for PNGs only.
  const masterDoc = cloneDocument(doc);
  await masterDoc.transform(
    textureCompress({ encoder: sharp, targetFormat: "webp", formats: PNG, lossless: true }),
  );
  const master = await io.writeBinary(masterDoc);

  let web: Uint8Array | null = null;
  let level = WEB_LEVELS[0]!;
  for (const candidate of WEB_LEVELS) {
    level = candidate;
    web = await encodeWeb(doc, candidate);
    if (maxWebBytes === null || web.byteLength <= maxWebBytes) break;
  }

  return {
    master,
    web: web!,
    report: {
      originalBytes: input.byteLength,
      masterBytes: master.byteLength,
      webBytes: web!.byteLength,
      materialsRemoved: materialsBefore - root.listMaterials().length,
      texturesBefore,
      texturesAfter: root.listTextures().length,
      losslessImages: pngs.length,
      webColourQuality: level.colour,
      webNormalMaps: level.normals,
      normalMapCount: normalMaps.size,
      imagesDownscaled,
      webLimitBytes: maxWebBytes,
    },
  };
}
