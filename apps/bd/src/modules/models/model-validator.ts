import { NodeIO, getBounds, type Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import draco3d from "draco3dgltf";
import { REQUIRED_MESHES, type ModelMeshReport, type ModelValidationReport } from "@ums/shared";

let ioPromise: Promise<NodeIO> | null = null;
/**
 * glTF reader/writer for every extension the app accepts, with the Draco and Meshopt codecs, so
 * compressed geometry can be read and written back compressed.
 */
export function getGltfIO() {
  ioPromise ??= (async () => {
    await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
    return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
      "meshopt.decoder": MeshoptDecoder,
      "meshopt.encoder": MeshoptEncoder,
      "draco3d.decoder": await draco3d.createDecoderModule(),
      "draco3d.encoder": await draco3d.createEncoderModule(),
    });
  })();
  return ioPromise;
}

/** three.js' GLTFLoader renames nodes via PropertyBinding.sanitizeNodeName. */
export const sanitizeNodeName = (name: string) => name.replace(/\s/g, "_").replace(/[[\]:./]/g, "");

export const MODEL_LIMITS = {
  maxTriangles: 150_000,
  maxTextureSize: 2048,
  minHeight: 0.3,
  maxHeight: 2,
};

/**
 * Structural validation of a garment GLB before it can be assigned to a published product.
 * Errors block use; warnings are shown to the admin.
 */
export async function validateGlb(buffer: Buffer | Uint8Array): Promise<ModelValidationReport> {
  const errors: string[] = [];
  const warnings: string[] = [];
  let doc: Document;
  try {
    doc = await (await getGltfIO()).readBinary(new Uint8Array(buffer));
  } catch (err) {
    return {
      ok: false,
      errors: [`Could not parse GLB: ${(err as Error).message}`],
      warnings,
      meshes: [],
      totalTriangles: 0,
      boundingBox: null,
      materials: [],
      textures: [],
      extensionsUsed: [],
    };
  }

  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) errors.push("The file has no scene");

  const meshes: ModelMeshReport[] = [];
  const seen = new Set<string>();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const rawName = node.getName() || mesh.getName();
    const name = sanitizeNodeName(rawName);
    if (!rawName)
      errors.push("A mesh node has no name — every mesh must be named (e.g. Body, LeftSleeve)");
    if (rawName && name !== rawName)
      warnings.push(`Mesh “${rawName}” will be renamed to “${name}” by the 3D loader`);
    if (seen.has(name)) errors.push(`Duplicate mesh name “${name}”`);
    seen.add(name);

    const prims = mesh.listPrimitives();
    if (prims.length > 1)
      warnings.push(`Mesh “${name}” has ${prims.length} primitives; use one material per mesh`);
    let triangles = 0;
    let vertices = 0;
    let hasNormals = true;
    let hasUVs = true;
    let material: string | null = null;
    for (const prim of prims) {
      const pos = prim.getAttribute("POSITION");
      const count = pos?.getCount() ?? 0;
      vertices += count;
      const indices = prim.getIndices();
      if (prim.getMode() === 4) triangles += Math.floor((indices?.getCount() ?? count) / 3);
      else warnings.push(`Mesh “${name}” uses a non-triangle primitive mode`);
      if (!prim.getAttribute("NORMAL")) hasNormals = false;
      if (!prim.getAttribute("TEXCOORD_0")) hasUVs = false;
      material ??= prim.getMaterial()?.getName() || null;
    }
    if (!hasNormals) errors.push(`Mesh “${name}” has no vertex normals`);
    if (!hasUVs) errors.push(`Mesh “${name}” has no UV coordinates (TEXCOORD_0)`);
    meshes.push({ name, triangles, vertices, hasNormals, hasUVs, material });
  }

  if (meshes.length === 0) errors.push("The file contains no meshes");
  for (const alternatives of REQUIRED_MESHES) {
    if (meshes.length && !alternatives.some((name) => seen.has(name)))
      errors.push(`Required mesh “${alternatives.join("” or “")}” is missing`);
  }

  const totalTriangles = meshes.reduce((s, m) => s + m.triangles, 0);
  if (totalTriangles > MODEL_LIMITS.maxTriangles)
    warnings.push(
      `${totalTriangles.toLocaleString()} triangles exceeds the ${MODEL_LIMITS.maxTriangles.toLocaleString()} budget`,
    );

  let boundingBox: ModelValidationReport["boundingBox"] = null;
  if (scene && meshes.length) {
    const b = getBounds(scene);
    boundingBox = {
      min: b.min as [number, number, number],
      max: b.max as [number, number, number],
    };
    const height = b.max[1] - b.min[1];
    if (height < MODEL_LIMITS.minHeight || height > MODEL_LIMITS.maxHeight)
      warnings.push(
        `Model is ${height.toFixed(2)} m tall; garments should be modelled at real-world scale in metres (Y-up)`,
      );
    const cx = (b.min[0] + b.max[0]) / 2;
    if (Math.abs(cx) > 0.05) warnings.push("Model is not centred on the X axis");
  }

  const textures = root.listTextures().map((t) => {
    const size = t.getSize();
    if (size && Math.max(size[0], size[1]) > MODEL_LIMITS.maxTextureSize)
      warnings.push(
        `Texture “${t.getName() || t.getURI()}” is larger than ${MODEL_LIMITS.maxTextureSize}px`,
      );
    return {
      name: t.getName() || t.getURI(),
      mimeType: t.getMimeType(),
      width: size?.[0] ?? null,
      height: size?.[1] ?? null,
    };
  });

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    meshes,
    totalTriangles,
    boundingBox,
    materials: root.listMaterials().map((m) => m.getName()),
    textures,
    extensionsUsed: root.listExtensionsUsed().map((e) => e.extensionName),
  };
}
