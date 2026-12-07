/**
 * Publish the garment models in apps/fd/public/<source>/ (see src/modules/models/public-models.ts)
 * and archive every other 3D model.
 *
 *   pnpm --filter @ums/backend models:sync [--dry-run] [--replace hoodie,tshirt]
 *
 * Each raw download is prepared (mesh names, size, tintable textures), then goes through the
 * same path as an admin upload: lossless master archived, web copy optimised to fit the storage
 * plan (Cloudinary) and validated. Models are matched by folder, so renaming one in the admin is
 * safe. `--replace` uploads a new file for existing models (bumps their version).
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import draco3d from "draco3dgltf";
import { isPublicModelSource, PUBLIC_MODEL_SOURCES, type PublicModelSource } from "@ums/shared";
import { prisma } from "../src/config/prisma";
import { audit } from "../src/modules/audit/audit.service";
import { prepareGarment } from "../src/modules/models/model-preparation";
import * as models from "../src/modules/models/models.service";
import { planSync, PUBLIC_MODELS } from "../src/modules/models/public-models";

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../fd/public");
/** Audit entries from this script have no user; the action names say what ran. */
const actor = { user: undefined, ip: undefined };

const dryRun = process.argv.includes("--dry-run");
const replaceArg = process.argv[process.argv.indexOf("--replace") + 1];
const replace = process.argv.includes("--replace")
  ? (replaceArg ?? "").split(",").filter(Boolean)
  : [];

function glbIn(source: PublicModelSource): string | null {
  try {
    const file = readdirSync(path.join(PUBLIC_DIR, source)).find((f) => /\.glb$/i.test(f));
    return file ? path.join(PUBLIC_DIR, source, file) : null;
  } catch {
    return null;
  }
}

async function prepared(source: PublicModelSource, file: string) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "draco3d.decoder": await draco3d.createDecoderModule(),
  });
  const doc = await io.read(file);
  const report = await prepareGarment(doc, PUBLIC_MODELS[source].prepare);
  const named = new Set(Object.values(PUBLIC_MODELS[source].prepare.rename ?? {}));
  const unnamed = report.meshes.filter((m) => !named.has(m.to)).map((m) => m.from);
  if (unnamed.length)
    console.warn(`  ${source}: meshes kept their raw names: ${unnamed.join(", ")}`);
  console.log(`  ${source}: height ${report.heightBefore} → ${report.heightAfter} m`);
  return {
    buffer: Buffer.from(await io.writeBinary(doc)),
    originalname: `${source}-${path.basename(file)}`,
  };
}

async function main() {
  const bad = replace.filter((s) => !isPublicModelSource(s));
  if (bad.length) throw new Error(`Unknown --replace source(s): ${bad.join(", ")}`);

  const files = Object.fromEntries(PUBLIC_MODEL_SOURCES.map((s) => [s, glbIn(s)]));
  const present = PUBLIC_MODEL_SOURCES.filter((s) => files[s]);
  const rows = await prisma.productModel.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, publicSource: true, _count: { select: { configs: true } } },
    orderBy: { createdAt: "asc" },
  });
  const plan = planSync(
    rows.map((r) => ({ ...r, productCount: r._count.configs })),
    present,
  );
  const reupload = plan.existing.filter((e) => replace.includes(e.source) && files[e.source]);

  console.log(`Public folders with a model: ${present.join(", ") || "none"}`);
  console.log(`Upload:   ${plan.upload.join(", ") || "—"}`);
  console.log(`Replace:  ${reupload.map((e) => e.source).join(", ") || "—"}`);
  console.log(`Adopt:    ${plan.adopt.map((a) => `${a.source} (${a.id})`).join(", ") || "—"}`);
  console.log(`Archive:  ${plan.archive.map((m) => `${m.name} (${m.id})`).join(", ") || "—"}`);
  if (plan.blocked.length)
    console.warn(
      `Kept, still used by products (reassign them, then sync again): ${plan.blocked
        .map((m) => `${m.name} (${m.productCount})`)
        .join(", ")}`,
    );
  if (dryRun) return;

  for (const { source, id } of plan.adopt) {
    await prisma.productModel.update({ where: { id }, data: { publicSource: source } });
    await audit(actor, "model.adopt_public", "ProductModel", id, { source });
  }
  for (const source of plan.upload) {
    console.log(`Uploading ${source}…`);
    const row = await models.create(
      actor,
      await prepared(source, files[source]!),
      PUBLIC_MODELS[source].name,
      source,
    );
    console.log(`  → ${row.name} v${row.version} ${row.status} (${row.id})`);
  }
  for (const { source, id } of reupload) {
    console.log(`Replacing ${source}…`);
    const row = await models.replaceFile(actor, id, await prepared(source, files[source]!));
    console.log(`  → ${row.name} v${row.version} ${row.status}`);
  }
  for (const m of plan.archive) await models.remove(actor, m.id);
  console.log("Sync complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
