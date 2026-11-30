/**
 * Builds a test fixture shaped like a typical Sketchfab garment download, to exercise
 * `prepare-model` without redistributing third-party assets:
 *   - one merged mesh named "Object_2", one material
 *   - a coloured (blue) base-colour JPEG with fabric-like noise
 *   - baked vertex colours (COLOR_0)
 *   - centimetre scale (≈ 100 units tall), offset from the origin
 *
 *   pnpm --filter @ums/backend exec tsx scripts/make-sketchfab-like-fixture.ts
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { flatten, join, dedup, prune } from "@gltf-transform/functions";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "../prisma/seed-assets/hoodie.glb");
const OUT = path.resolve(here, "../tests/fixtures/sketchfab-like-hoodie.glb");

async function blueFabric(size = 512) {
  const data = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // Navy-blue base with a diagonal knit pattern and some noise.
      const knit = Math.sin((x + y) * 0.9) * 0.5 + 0.5;
      const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const k = 0.75 + 0.2 * knit + 0.05 * n;
      const i = (y * size + x) * 3;
      data[i] = Math.round(40 * k);
      data[i + 1] = Math.round(70 * k);
      data[i + 2] = Math.round(160 * k);
    }
  return sharp(data, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 88 })
    .toBuffer();
}

async function main() {
  const io = new NodeIO();
  const doc = await io.read(SRC);
  const root = doc.getRoot();

  const mat = doc
    .createMaterial("Hoodie_Mat")
    .setBaseColorTexture(
      doc
        .createTexture("hoodie_baseColor")
        .setImage(new Uint8Array(await blueFabric()))
        .setMimeType("image/jpeg")
        .setURI("hoodie_baseColor.jpg"),
    )
    .setRoughnessFactor(0.9)
    .setMetallicFactor(0);
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives()) {
      prim.setMaterial(mat);
      const count = prim.getAttribute("POSITION")!.getCount();
      const colors = new Float32Array(count * 4).fill(1);
      for (let i = 0; i < count; i++) colors[i * 4] = 0.6; // reddish tint baked in vertex colours
      prim.setAttribute(
        "COLOR_0",
        doc.createAccessor().setType("VEC4").setArray(colors).setBuffer(root.listBuffers()[0]!),
      );
    }
  await doc.transform(flatten(), join({ keepNamed: false }), dedup(), prune());

  const meshNode = root.listNodes().find((n) => n.getMesh())!;
  meshNode.setName("Object_2");
  meshNode.getMesh()!.setName("Object_2");
  // Wrap in a cm-scale, offset parent like many exports.
  const parent = doc
    .createNode("Sketchfab_model")
    .setScale([100, 100, 100])
    .setTranslation([35, 12, -8]);
  const scene = root.getDefaultScene() ?? root.listScenes()[0]!;
  root.setDefaultScene(scene);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    parent.addChild(child);
  }
  scene.addChild(parent);

  await io.write(OUT, doc);
  console.log(
    `Wrote ${OUT}: meshes=${root.listMeshes().map((m) => m.getName())}, materials=${root.listMaterials().length}`,
  );
}

void main();
