import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import type { FontDto, FontUpdateInput } from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";
import { storeAsset, toAssetDto } from "../assets/asset.service";

const include = { asset: true } satisfies Prisma.FontInclude;
type FontRow = Prisma.FontGetPayload<{ include: typeof include }>;

const toDto = (f: FontRow): FontDto => ({
  id: f.id,
  family: f.family,
  displayName: f.displayName,
  weight: f.weight,
  style: f.style === "italic" ? "italic" : "normal",
  licenseNote: f.licenseNote,
  status: f.status,
  asset: toAssetDto(f.asset),
  updatedAt: f.updatedAt.toISOString(),
});

export async function list() {
  const rows = await prisma.font.findMany({
    where: { deletedAt: null },
    include,
    orderBy: [{ family: "asc" }, { weight: "asc" }],
  });
  return rows.map(toDto);
}

export async function create(
  req: Request,
  file: Express.Multer.File,
  meta: {
    family: string;
    displayName: string;
    weight: number;
    style: "normal" | "italic";
    licenseNote?: string | null;
  },
) {
  const asset = await storeAsset({
    kind: "FONT",
    buffer: file.buffer,
    originalName: file.originalname,
    userId: req.user?.id,
  });
  const row = await prisma.font.create({
    data: { ...meta, licenseNote: meta.licenseNote ?? null, assetId: asset.id },
    include,
  });
  await audit(req, "font.create", "Font", row.id, { family: row.family, assetId: asset.id });
  return toDto(row);
}

export async function replaceFile(req: Request, id: string, file: Express.Multer.File) {
  const existing = await getOrThrow(id);
  const asset = await storeAsset({
    kind: "FONT",
    buffer: file.buffer,
    originalName: file.originalname,
    userId: req.user?.id,
  });
  const row = await prisma.font.update({ where: { id }, data: { assetId: asset.id }, include });
  await audit(req, "font.replace_file", "Font", id, { from: existing.assetId, to: asset.id });
  return toDto(row);
}

export async function update(req: Request, id: string, input: FontUpdateInput) {
  await getOrThrow(id);
  const row = await prisma.font.update({ where: { id }, data: input, include });
  await audit(req, "font.update", "Font", id, input as Prisma.InputJsonValue);
  return toDto(row);
}

export async function remove(req: Request, id: string) {
  await getOrThrow(id);
  await prisma.$transaction(async (tx) => {
    await tx.productFont.deleteMany({ where: { fontId: id } });
    await tx.font.update({ where: { id }, data: { deletedAt: new Date(), status: "ARCHIVED" } });
    await audit(req, "font.delete", "Font", id, undefined, tx);
  });
}

async function getOrThrow(id: string) {
  const row = await prisma.font.findFirst({ where: { id, deletedAt: null }, include });
  if (!row) throw AppError.notFound("Font");
  return row;
}
