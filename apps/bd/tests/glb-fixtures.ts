import { Document, NodeIO } from "@gltf-transform/core";
import { KHRMaterialsVariants } from "@gltf-transform/extensions";
import sharp from "sharp";

/** Deterministic fabric-like RGB PNG (smooth gradient with fine grain): lossy encoding changes it slightly. */
async function noisePng(seed: number, size = 128) {
  const px = Buffer.alloc(size * size * 3);
  let x = seed * 2654435761;
  for (let i = 0; i < px.length; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    const p = Math.floor(i / 3);
    const gradient = ((p % size) + Math.floor(p / size)) * (127 / size);
    px[i] = Math.round(gradient + (i % 3) * 30 + (x >>> 28)); // grain: 0–15
  }
  return new Uint8Array(
    await sharp(px, { raw: { width: size, height: size, channels: 3 } })
      .png()
      .toBuffer(),
  );
}

/** A garment with a PNG base colour, a PNG normal map and one extra colourway (variants). */
export async function texturedGarmentGlb() {
  const doc = new Document();
  const buf = doc.createBuffer();
  const acc = (type: "VEC2" | "VEC3", array: Float32Array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(buf);
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", acc("VEC3", new Float32Array([0, 0, 0, 0.5, 0, 0, 0, 0.8, 0])))
    .setAttribute("NORMAL", acc("VEC3", new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1])))
    .setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array([0, 0, 1, 0, 0, 1])));
  const png = async (name: string, seed: number) =>
    doc
      .createTexture(name)
      .setImage(await noisePng(seed))
      .setMimeType("image/png");
  prim.setMaterial(
    doc
      .createMaterial("Fabric")
      .setBaseColorTexture(await png("fabric", 1))
      .setNormalTexture(await png("fabric-normal", 2)),
  );
  doc
    .createScene()
    .addChild(doc.createNode("Body").setMesh(doc.createMesh("Body").addPrimitive(prim)));

  const variants = doc.createExtension(KHRMaterialsVariants);
  const red = doc.createMaterial("Red").setBaseColorTexture(await png("red", 3));
  prim.setExtension(
    "KHR_materials_variants",
    variants
      .createMappingList()
      .addMapping(
        variants.createMapping().setMaterial(red).addVariant(variants.createVariant("Red")),
      ),
  );
  return new NodeIO().registerExtensions([KHRMaterialsVariants]).writeBinary(doc);
}
