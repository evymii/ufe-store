import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import {
  DEFAULT_CAMERA_PRESETS,
  cameraPresetsSchema,
  type CameraPresets,
  type ModelUpdateInput,
  type ModelOptimizationReport,
  type ModelValidationReport,
  type ProductModelDto,
} from "@ums/shared";
import { createHash } from "node:crypto";
import { prisma } from "../../config/prisma";
import { archive, storage } from "../../storage/storage";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";
import { detectFile, storeAsset, toAssetDto } from "../assets/asset.service";
import { validateGlb } from "./model-validator";
import { optimizeGlb } from "./model-optimizer";

const include = {
  asset: true,
  _count: { select: { configs: true } },
} satisfies Prisma.ProductModelInclude;
type ModelRow = Prisma.ProductModelGetPayload<{ include: typeof include }>;

export const toModelDto = (m: ModelRow): ProductModelDto => ({
  id: m.id,
  name: m.name,
  version: m.version,
  status: m.status,
  asset: toAssetDto(m.asset),
  optimization: (m.optimization as ModelOptimizationReport | null) ?? null,
  hasMaster: !!m.masterKey,
  meshNames: m.meshNames,
  validation: (m.validation as ModelValidationReport | null) ?? null,
  cameraPresets: parsePresets(m.cameraPresets),
  notes: m.notes,
  productCount: m._count.configs,
  updatedAt: m.updatedAt.toISOString(),
});

export function parsePresets(json: unknown): CameraPresets {
  const parsed = cameraPresetsSchema.safeParse(json);
  return parsed.success ? parsed.data : DEFAULT_CAMERA_PRESETS;
}

/** Frames the model from four sides based on its bounding box. */
export function presetsFromBounds(report: ModelValidationReport): CameraPresets {
  const bb = report.boundingBox;
  if (!bb) return DEFAULT_CAMERA_PRESETS;
  const c: [number, number, number] = [
    (bb.min[0] + bb.max[0]) / 2,
    (bb.min[1] + bb.max[1]) / 2,
    (bb.min[2] + bb.max[2]) / 2,
  ];
  const size = Math.max(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1]);
  const d = size * 1.9;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const at = (dx: number, dz: number) => ({
    position: [r(c[0] + dx), r(c[1] + size * 0.05), r(c[2] + dz)] as [number, number, number],
    target: c.map(r) as [number, number, number],
  });
  return { front: at(0, d), back: at(0, -d), left: at(-d, 0), right: at(d, 0) };
}

/** Who is acting: an admin request, or a maintenance script (no user). */
type Actor = Pick<Request, "user" | "ip">;
/** An uploaded GLB: a multer file, or one read from disk by a script. */
type GlbFile = Pick<Express.Multer.File, "buffer" | "originalname">;

const statusFrom = (report: ModelValidationReport): "VALID" | "INVALID" =>
  report.ok ? "VALID" : "INVALID";

export async function list() {
  const rows = await prisma.productModel.findMany({
    where: { deletedAt: null },
    include,
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(toModelDto);
}

export async function get(id: string) {
  return toModelDto(await getOrThrow(id));
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

/**
 * Optimises an uploaded GLB (model-optimizer.ts), archives the lossless master and stores the
 * web copy as the model's public asset. Validation runs on the web copy — what customers load.
 */
async function ingest(req: Actor, file: GlbFile) {
  detectFile("MODEL", file.buffer); // content check before the (slow) optimisation
  let optimized;
  try {
    optimized = await optimizeGlb(new Uint8Array(file.buffer), storage.maxBytes ?? null);
  } catch (error) {
    throw AppError.unprocessable(`The GLB could not be read: ${(error as Error).message}`);
  }
  const { master, web, report } = optimized;
  if (storage.maxBytes && web.byteLength > storage.maxBytes)
    throw AppError.unprocessable(
      `Even optimised for the web this model is ${mb(web.byteLength)}; the storage plan accepts ` +
        `${mb(storage.maxBytes)} per file. Export it with fewer or smaller textures.`,
    );

  let masterKey: string | null = null;
  if (archive) {
    const masterSum = createHash("sha256").update(master).digest("hex");
    masterKey = `models/${masterSum.slice(0, 2)}/${masterSum}.glb`;
    if (!(await archive.exists(masterKey)))
      await archive.put(masterKey, Buffer.from(master), "model/gltf-binary");
  }

  const asset = await storeAsset({
    kind: "MODEL",
    buffer: Buffer.from(web),
    originalName: file.originalname,
    userId: req.user?.id,
  });
  const validation = await validateGlb(web);
  return {
    asset,
    validation,
    fields: {
      masterKey,
      masterBytes: masterKey ? master.byteLength : null,
      optimization: report as unknown as Prisma.InputJsonValue,
    },
  };
}

/** `publicSource`: the apps/fd/public folder the file comes from (`pnpm models:sync`). */
export async function create(req: Actor, file: GlbFile, name: string, publicSource?: string) {
  const { asset, validation: report, fields } = await ingest(req, file);
  const row = await prisma.productModel.create({
    data: {
      name,
      publicSource,
      assetId: asset.id,
      ...fields,
      status: statusFrom(report),
      meshNames: report.meshes.map((m) => m.name),
      validation: report as unknown as Prisma.InputJsonValue,
      cameraPresets: presetsFromBounds(report),
    },
    include,
  });
  await audit(req, "model.create", "ProductModel", row.id, {
    name,
    publicSource,
    assetId: asset.id,
    masterKey: fields.masterKey,
    ok: report.ok,
  });
  return toModelDto(row);
}

/** Uploading a new file bumps the model version; the previous asset is retained. */
export async function replaceFile(req: Actor, id: string, file: GlbFile) {
  const existing = await getOrThrow(id);
  const { asset, validation: report, fields } = await ingest(req, file);
  const row = await prisma.productModel.update({
    where: { id },
    data: {
      assetId: asset.id,
      ...fields,
      version: existing.version + 1,
      status: statusFrom(report),
      meshNames: report.meshes.map((m) => m.name),
      validation: report as unknown as Prisma.InputJsonValue,
      // A new file may have different proportions; re-frame the camera views.
      cameraPresets: presetsFromBounds(report),
    },
    include,
  });
  await audit(req, "model.replace_file", "ProductModel", id, {
    from: existing.assetId,
    to: asset.id,
    version: row.version,
    ok: report.ok,
  });
  return toModelDto(row);
}

/** The archived lossless master of the model's current file. */
export async function master(id: string) {
  const row = await getOrThrow(id);
  if (!row.masterKey || !archive) throw AppError.notFound("Master file");
  const base = row.asset.originalName.replace(/\.glb$/i, "").replace(/[^\w.-]+/g, "-") || "model";
  return { body: await archive.get(row.masterKey), fileName: `${base}-master-v${row.version}.glb` };
}

export async function revalidate(req: Request, id: string) {
  const existing = await getOrThrow(id);
  const report = await validateGlb(await storage.get(existing.asset.storageKey));
  const row = await prisma.productModel.update({
    where: { id },
    data: {
      status: statusFrom(report),
      meshNames: report.meshes.map((m) => m.name),
      validation: report as unknown as Prisma.InputJsonValue,
    },
    include,
  });
  await audit(req, "model.validate", "ProductModel", id, { ok: report.ok });
  return toModelDto(row);
}

export async function update(req: Request, id: string, input: ModelUpdateInput) {
  await getOrThrow(id);
  const row = await prisma.productModel.update({ where: { id }, data: input, include });
  await audit(req, "model.update", "ProductModel", id, input as Prisma.InputJsonValue);
  return toModelDto(row);
}

export async function remove(req: Actor, id: string) {
  const existing = await getOrThrow(id);
  if (existing._count.configs > 0)
    throw AppError.conflict("Model is assigned to products; unassign it before deleting");
  await prisma.productModel.update({
    where: { id },
    data: { deletedAt: new Date(), status: "ARCHIVED" },
  });
  await audit(req, "model.delete", "ProductModel", id);
}

async function getOrThrow(id: string) {
  const row = await prisma.productModel.findFirst({ where: { id, deletedAt: null }, include });
  if (!row) throw AppError.notFound("Model");
  return row;
}
