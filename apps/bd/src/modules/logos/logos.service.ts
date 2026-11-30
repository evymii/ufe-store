import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import type { LogoDto, LogoUpdateInput } from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";
import { storeAsset, toAssetDto } from "../assets/asset.service";
import { republishLive, type RepublishResult } from "../customization/customization.service";

const include = {
  asset: true,
  colors: true,
  _count: { select: { products: true } },
} satisfies Prisma.LogoInclude;

type LogoRow = Prisma.LogoGetPayload<{ include: typeof include }>;

const toDto = (l: LogoRow): LogoDto => ({
  id: l.id,
  name: l.name,
  description: l.description,
  tintable: l.tintable,
  aspectRatio: l.aspectRatio,
  status: l.status,
  asset: toAssetDto(l.asset),
  colorIds: l.colors.map((c) => c.colorId),
  productCount: l._count.products,
  updatedAt: l.updatedAt.toISOString(),
});

export async function list() {
  const rows = await prisma.logo.findMany({
    where: { deletedAt: null },
    include,
    orderBy: { name: "asc" },
  });
  return rows.map(toDto);
}

export async function get(id: string) {
  return toDto(await getOrThrow(id));
}

/**
 * Uploading a logo makes it available straight away: it is published, added to every live
 * customisable product, and those products are re-published so the editor shows it.
 * Tintable logos start with every palette colour permitted (narrow it down in Edit).
 */
export async function create(
  req: Request,
  file: Express.Multer.File,
  meta: { name: string; description?: string | null; tintable?: boolean },
) {
  const asset = await storeAsset({
    kind: "LOGO",
    buffer: file.buffer,
    originalName: file.originalname,
    userId: req.user?.id,
  });
  const tintable = meta.tintable ?? false;
  const { row, productIds } = await prisma.$transaction(async (tx) => {
    const colorIds = tintable
      ? (
          await tx.color.findMany({
            where: { deletedAt: null, status: "PUBLISHED" },
            select: { id: true },
          })
        ).map((c) => c.id)
      : [];
    const logo = await tx.logo.create({
      data: {
        name: meta.name,
        description: meta.description || null,
        tintable,
        status: tintable && !colorIds.length ? "DRAFT" : "PUBLISHED",
        assetId: asset.id,
        aspectRatio: asset.width! / asset.height!,
        colors: { create: colorIds.map((colorId) => ({ colorId })) },
      },
    });
    const productIds = logo.status === "PUBLISHED" ? await assignToLiveProducts(tx, logo.id) : [];
    await audit(req, "logo.create", "Logo", logo.id, { name: logo.name, assetId: asset.id }, tx);
    const row = await tx.logo.findUniqueOrThrow({ where: { id: logo.id }, include });
    return { row, productIds };
  });
  const autoPublish = row.status === "PUBLISHED" ? await republishLive(req, productIds) : undefined;
  return withAutoPublish(row, autoPublish);
}

export async function replaceFile(req: Request, id: string, file: Express.Multer.File) {
  const existing = await getOrThrow(id);
  const asset = await storeAsset({
    kind: "LOGO",
    buffer: file.buffer,
    originalName: file.originalname,
    userId: req.user?.id,
  });
  const row = await prisma.logo.update({
    where: { id },
    data: { assetId: asset.id, aspectRatio: asset.width! / asset.height! },
    include,
  });
  await audit(req, "logo.replace_file", "Logo", id, { from: existing.assetId, to: asset.id });
  return withAutoPublish(row, await republishAssigned(req, id));
}

export async function update(req: Request, id: string, input: LogoUpdateInput) {
  const existing = await getOrThrow(id);
  const { colorIds: requestedColorIds, ...data } = input;
  if (data.description !== undefined) data.description = data.description || null;

  const tintable = data.tintable ?? existing.tintable;
  // Full-colour artwork cannot be tinted, so its permitted colours are cleared.
  const colorIds = tintable
    ? requestedColorIds && [...new Set(requestedColorIds)]
    : existing.colors.length || requestedColorIds?.length
      ? []
      : undefined;
  const effectiveColors = colorIds ?? existing.colors.map((c) => c.colorId);
  if ((data.status ?? existing.status) === "PUBLISHED" && tintable && !effectiveColors.length)
    throw AppError.badRequest(
      "Choose at least one permitted colour before publishing a tintable logo",
    );

  const row = await prisma.$transaction(async (tx) => {
    if (colorIds) {
      await assertColorsExist(tx, colorIds);
      await tx.logoColor.deleteMany({ where: { logoId: id } });
      await tx.logoColor.createMany({ data: colorIds.map((colorId) => ({ logoId: id, colorId })) });
    }
    // Publishing a logo puts it on every live customisable product, same as a fresh upload.
    // (Also when a published logo is on no product at all, e.g. uploaded before auto-assign.)
    if (
      (data.status ?? existing.status) === "PUBLISHED" &&
      (existing.status !== "PUBLISHED" || existing._count.products === 0)
    )
      await assignToLiveProducts(tx, id);
    const updated = await tx.logo.update({ where: { id }, data, include });
    await audit(req, "logo.update", "Logo", id, input as Prisma.InputJsonValue, tx);
    return updated;
  });
  return withAutoPublish(row, await republishAssigned(req, id));
}

export async function remove(req: Request, id: string) {
  await getOrThrow(id);
  const assigned = await prisma.productLogo.findMany({
    where: { logoId: id },
    select: { productId: true },
  });
  await prisma.$transaction(async (tx) => {
    await tx.productLogo.deleteMany({ where: { logoId: id } });
    await tx.logo.update({ where: { id }, data: { deletedAt: new Date(), status: "ARCHIVED" } });
    await audit(req, "logo.delete", "Logo", id, undefined, tx);
  });
  // Take the archived logo out of the live editors too.
  return republishLive(
    req,
    assigned.map((a) => a.productId),
  );
}

/** Adds the logo to every product that is already live in the editor. Returns their ids. */
async function assignToLiveProducts(tx: Prisma.TransactionClient, logoId: string) {
  const products = await tx.product.findMany({
    where: { deletedAt: null, customization: { isNot: null }, releases: { some: {} } },
    select: { id: true, _count: { select: { logos: true } } },
  });
  await tx.productLogo.createMany({
    data: products.map((p) => ({ productId: p.id, logoId, sortOrder: p._count.logos })),
    skipDuplicates: true,
  });
  return products.map((p) => p.id);
}

/** Re-publishes the live products this logo is assigned to, so edits reach the editor. */
async function republishAssigned(req: Request, logoId: string) {
  const assigned = await prisma.productLogo.findMany({
    where: { logoId },
    select: { productId: true },
  });
  return republishLive(
    req,
    assigned.map((a) => a.productId),
  );
}

function withAutoPublish(row: LogoRow, autoPublish?: RepublishResult): LogoDto {
  return autoPublish ? { ...toDto(row), autoPublish } : toDto(row);
}

async function getOrThrow(id: string) {
  const row = await prisma.logo.findFirst({ where: { id, deletedAt: null }, include });
  if (!row) throw AppError.notFound("Logo");
  return row;
}

export async function assertColorsExist(tx: Prisma.TransactionClient, ids: string[]) {
  if (!ids.length) return;
  const count = await tx.color.count({ where: { id: { in: ids }, deletedAt: null } });
  if (count !== new Set(ids).size) throw AppError.badRequest("One or more colours do not exist");
}
