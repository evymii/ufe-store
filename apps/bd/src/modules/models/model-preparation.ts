import { getBounds, type Document, type Texture } from "@gltf-transform/core";
import {
  center,
  dedup,
  flatten,
  prune,
  textureCompress,
  transformMesh,
} from "@gltf-transform/functions";
import sharp from "sharp";
import { sanitizeNodeName } from "./model-validator";

/**
 * Turns a third-party garment model (e.g. a Sketchfab download) into one the configurator can
 * recolour:
 *
 *  1. Scale to real-world size (metres) and place it centred on X/Z, standing on y = 0.
 *  2. Give every mesh node a stable, loader-safe name (optionally via a rename map).
 *  3. Remove baked vertex colours (COLOR_0), which would otherwise tint every zone.
 *  4. Make base-colour textures *tintable*: desaturate to greyscale and normalise brightness so
 *     that `texture × zoneColour` produces the chosen colour while keeping the fabric detail
 *     (folds, stitching, AO) baked into the original texture. Base-colour factors become white.
 *
 * Normal / roughness / occlusion maps are left untouched.
 */
export interface PrepareOptions {
  /** Target garment height in metres. Omit to keep the authored scale if it is plausible. */
  targetHeight?: number;
  /** Rename meshes: { "Object_2": "Body" }. Applied after sanitising names. */
  rename?: Record<string, string>;
  /** Mean luminance (0–1) of the desaturated base-colour texture. */
  targetLuminance?: number;
  /** Mesh names (after renaming) whose material should be fabric, not metal (e.g. cords). */
  nonMetal?: string[];
  /** Re-encode all textures as WebP (much smaller than PNG). */
  webp?: boolean;
}

export interface PrepareReport {
  scaleApplied: number;
  heightBefore: number;
  heightAfter: number;
  meshes: { from: string; to: string }[];
  vertexColorsRemoved: number;
  /** Materials removed with the KHR_materials_variants colourways. */
  variantsRemoved: number;
  /** Morph targets baked into base geometry and removed. */
  morphTargetsBaked: number;
  texturesDesaturated: { name: string; meanBefore: number; meanAfter: number }[];
}

const PLAUSIBLE_HEIGHT = { min: 0.3, max: 2 };
const DEFAULT_HEIGHT = 0.8;

async function desaturate(texture: Texture, targetMean: number) {
  const input = texture.getImage();
  if (!input) return null;
  const img = sharp(Buffer.from(input)).ensureAlpha();
  const grey = await img
    .clone()
    .greyscale()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const v of grey.data) sum += v;
  const mean = sum / grey.data.length / 255;
  // Lift brightness so the average texel ≈ targetMean (clamped to avoid blowing out detail).
  // Baked textures can be almost black (e.g. dark cuffs); allow a strong lift.
  const gain = Math.min(20, targetMean / Math.max(mean, 0.01));
  const out = await img.clone().greyscale().linear(gain, 0).png({ compressionLevel: 9 }).toBuffer();
  texture.setImage(new Uint8Array(out)).setMimeType("image/png");
  if (texture.getURI()) texture.setURI(texture.getURI().replace(/\.(jpe?g|webp)$/i, ".png"));
  return {
    meanBefore: Math.round(mean * 1000) / 1000,
    meanAfter: Math.round(Math.min(1, mean * gain) * 1000) / 1000,
  };
}

export async function prepareGarment(
  doc: Document,
  opts: PrepareOptions = {},
): Promise<PrepareReport> {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new Error("Model has no scene");

  // 0. Morph targets (blend shapes) --------------------------------------------------------------
  // Garments exported from cloth tools often carry fit/size blend shapes. Bake the current weights
  // into the base geometry and drop the targets: the shape is unchanged, the file is smaller, and
  // decal projection (which reads base positions) matches what is rendered.
  let morphTargetsBaked = 0;
  for (const mesh of root.listMeshes()) {
    const weights = mesh.getWeights();
    for (const prim of mesh.listPrimitives()) {
      const targets = prim.listTargets();
      if (!targets.length) continue;
      for (const semantic of ["POSITION", "NORMAL"] as const) {
        const base = prim.getAttribute(semantic);
        if (!base) continue;
        const out = base.clone();
        const v = [0, 0, 0],
          d = [0, 0, 0];
        for (let i = 0; i < out.getCount(); i++) {
          out.getElement(i, v);
          targets.forEach((target, t) => {
            const w = weights[t] ?? 0;
            const delta = target.getAttribute(semantic);
            if (!w || !delta) return;
            delta.getElement(i, d);
            v[0] += w * d[0]!;
            v[1] += w * d[1]!;
            v[2] += w * d[2]!;
          });
          if (semantic === "NORMAL") {
            const len = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
            v[0]! /= len;
            v[1]! /= len;
            v[2]! /= len;
          }
          out.setElement(i, v);
        }
        prim.setAttribute(semantic, out);
      }
      for (const target of targets) {
        prim.removeTarget(target);
        target.dispose();
        morphTargetsBaked++;
      }
    }
    mesh.setWeights([]);
  }

  // 1. Scale + placement ------------------------------------------------------------------------
  const before = getBounds(scene);
  const heightBefore = before.max[1] - before.min[1];
  let scale = 1;
  if (opts.targetHeight) scale = opts.targetHeight / heightBefore;
  else if (heightBefore < PLAUSIBLE_HEIGHT.min || heightBefore > PLAUSIBLE_HEIGHT.max)
    scale = DEFAULT_HEIGHT / heightBefore;
  if (Math.abs(scale - 1) > 1e-6) {
    for (const node of scene.listChildren()) {
      const s = node.getScale();
      const t = node.getTranslation();
      node.setScale([s[0] * scale, s[1] * scale, s[2] * scale]);
      node.setTranslation([t[0] * scale, t[1] * scale, t[2] * scale]);
    }
  }
  await doc.transform(center({ pivot: "below" }));
  // Bake every node transform into the vertices so each mesh's local space is metres with an
  // identity transform — the editor stores design positions/sizes in mesh-local metres.
  await doc.transform(flatten());
  for (const node of root.listNodes()) {
    let mesh = node.getMesh();
    if (!mesh) continue;
    const users = mesh.listParents().filter((p) => p.propertyType === "Node").length;
    if (users > 1) node.setMesh((mesh = mesh.clone()));
    transformMesh(mesh, node.getWorldMatrix());
    node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  for (const node of scene.listChildren())
    node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const after = getBounds(scene);

  // 2. Mesh names -------------------------------------------------------------------------------
  const meshes: PrepareReport["meshes"] = [];
  const used = new Set<string>();
  const meshNodes = root.listNodes().filter((n) => n.getMesh());
  meshNodes.forEach((node, i) => {
    const original = node.getName() || node.getMesh()!.getName() || "";
    let name = sanitizeNodeName(original) || `Part${i + 1}`;
    name = opts.rename?.[name] ?? opts.rename?.[original] ?? name;
    // A single-piece garment is the body; generic export names (Object_2, mesh_0…) carry no meaning.
    if (
      meshNodes.length === 1 &&
      !opts.rename?.[original] &&
      !opts.rename?.[sanitizeNodeName(original)]
    )
      name = "Body";
    let unique = name;
    for (let k = 2; used.has(unique); k++) unique = `${name}${k}`;
    used.add(unique);
    node.setName(unique);
    node.getMesh()!.setName(unique);
    meshes.push({ from: original || "(unnamed)", to: unique });
  });

  // Alternative colourways (KHR_materials_variants) are irrelevant — the configurator recolours
  // zones itself — and can multiply file size. Drop them so unused materials/textures prune away.
  let variantsRemoved = 0;
  for (const ext of root.listExtensionsUsed())
    if (ext.extensionName === "KHR_materials_variants") {
      variantsRemoved = root.listMaterials().length;
      ext.dispose();
    }
  if (variantsRemoved) {
    await doc.transform(prune());
    variantsRemoved -= root.listMaterials().length;
  }

  // 3. Vertex colours ---------------------------------------------------------------------------
  let vertexColorsRemoved = 0;
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives())
      if (prim.getAttribute("COLOR_0")) {
        prim.setAttribute("COLOR_0", null);
        vertexColorsRemoved++;
      }

  // 4. Tintable base colour ---------------------------------------------------------------------
  const texturesDesaturated: PrepareReport["texturesDesaturated"] = [];
  const done = new Set<Texture>();
  for (const material of root.listMaterials()) {
    material.setBaseColorFactor([1, 1, 1, material.getBaseColorFactor()[3]]);
    const tex = material.getBaseColorTexture();
    if (tex && !done.has(tex)) {
      done.add(tex);
      const r = await desaturate(tex, opts.targetLuminance ?? 0.82);
      if (r) texturesDesaturated.push({ name: tex.getName() || tex.getURI() || "baseColor", ...r });
    }
  }

  // 5. Material fixes ------------------------------------------------------------------------
  for (const node of meshNodes)
    if (opts.nonMetal?.includes(node.getName()))
      for (const prim of node.getMesh()!.listPrimitives()) prim.getMaterial()?.setMetallicFactor(0);

  await doc.transform(dedup(), prune());
  if (opts.webp)
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: "webp", quality: 86 }));

  return {
    scaleApplied: Math.round(scale * 1e6) / 1e6,
    heightBefore: Math.round(heightBefore * 1000) / 1000,
    heightAfter: Math.round((after.max[1] - after.min[1]) * 1000) / 1000,
    meshes,
    vertexColorsRemoved,
    variantsRemoved,
    morphTargetsBaked,
    texturesDesaturated,
  };
}
