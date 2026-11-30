/**
 * Prepare a downloaded garment model (GLB or glTF folder from Sketchfab, Blender, …) for the
 * configurator, then validate it.
 *
 *   pnpm --filter @ums/backend prepare:model <input.glb|scene.gltf> <output.glb> \
 *        [--height 0.8] [--rename Object_2=Body,Object_3=Hood]
 *
 * Upload the output via Admin → 3D models (or pass --register "Name" to add it to the
 * database directly, development only).
 */
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import draco3d from "draco3dgltf";
import { prepareGarment } from "../src/modules/models/model-preparation";
import { validateGlb } from "../src/modules/models/model-validator";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const [input, output] = process.argv
    .slice(2)
    .filter((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--"));
  if (!input || !output) {
    console.error(
      "Usage: prepare-model <input.glb|.gltf> <output.glb> [--height 0.8] [--rename A=Body,B=Hood] [--non-metal Cord] [--webp]",
    );
    process.exit(1);
  }
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "draco3d.decoder": await draco3d.createDecoderModule(),
  });

  const doc = await io.read(path.resolve(input));
  const rename = Object.fromEntries(
    (arg("rename") ?? "")
      .split(",")
      .filter(Boolean)
      .map((pair) => pair.split("=").map((s) => s.trim()) as [string, string]),
  );
  const height = arg("height") ? Number(arg("height")) : undefined;
  const nonMetal = (arg("non-metal") ?? "").split(",").filter(Boolean);
  const report = await prepareGarment(doc, {
    targetHeight: height,
    rename,
    nonMetal,
    webp: process.argv.includes("--webp"),
  });

  const glb = await io.writeBinary(doc);
  await io.write(path.resolve(output), doc);
  const validation = await validateGlb(glb);

  console.log(
    JSON.stringify(
      {
        prepared: report,
        validation: {
          ok: validation.ok,
          errors: validation.errors,
          warnings: validation.warnings,
          meshes: validation.meshes,
          triangles: validation.totalTriangles,
          bbox: validation.boundingBox,
        },
      },
      null,
      2,
    ),
  );
  console.log(
    `\nWrote ${output} (${(glb.byteLength / 1024).toFixed(0)} KB) — ${validation.ok ? "VALID" : "INVALID"}`,
  );
  if (!validation.ok) process.exit(2);
}

void main();
