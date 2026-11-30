import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import {
  DEFAULT_LIMITS,
  DEFAULT_TOOLS,
  type AdminProductDto,
  type ProductInput,
  type PublishStatus,
  type VariantDto,
  type VariantInput,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";
import { assetUrl, storeAsset } from "../assets/asset.service";
import {
  buildConfigurationCandidate,
  snapshotsEqual,
} from "../customization/configuration.builder";

const include = {
  category: { select: { id: true, name: true } },
  images: { include: { asset: true }, orderBy: { sortOrder: "asc" } },
  variants: { where: { deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { size: "asc" }] },
  releases: { orderBy: { version: "desc" }, take: 1 },
} satisfies Prisma.ProductInclude;
type ProductRow = Prisma.ProductGetPayload<{ include: typeof include }>;

export const toVariantDto = (v: ProductRow["variants"][number]): VariantDto => ({
  id: v.id,
  sku: v.sku,
  size: v.size,
  priceDelta: v.priceDelta,
  stock: v.stock,
  sortOrder: v.sortOrder,
  active: v.active,
});

async function toDto(p: ProductRow, withDiff = false): Promise<AdminProductDto> {
  const latest = p.releases[0] ?? null;
  let hasUnpublishedChanges = latest === null;
  if (withDiff && latest) {
    const candidate = await buildConfigurationCandidate(p.id);
    hasUnpublishedChanges = !snapshotsEqual(candidate.configuration, latest.snapshot);
  }
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    basePrice: p.basePrice,
    currency: p.currency,
    featured: p.featured,
    status: p.status,
    categoryId: p.categoryId,
    category: p.category,
    images: p.images.map((i) => ({
      id: i.id,
      url: assetUrl(i.asset),
      alt: i.alt,
      sortOrder: i.sortOrder,
    })),
    variants: p.variants.map(toVariantDto),
    publishedConfigVersion: latest?.version ?? null,
    hasUnpublishedChanges,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function list(query: {
  page: number;
  pageSize: number;
  q?: string;
  status?: PublishStatus;
}) {
  const where: Prisma.ProductWhereInput = {
    deletedAt: null,
    ...(query.status ? { status: query.status } : {}),
    ...(query.q ? { name: { contains: query.q, mode: "insensitive" } } : {}),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include,
      orderBy: { updatedAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.product.count({ where }),
  ]);
  return { rows: await Promise.all(rows.map((r) => toDto(r))), total };
}

export async function get(id: string) {
  return toDto(await getOrThrow(id), true);
}

export async function create(req: Request, input: ProductInput) {
  await assertCategory(input.categoryId);
  const row = await prisma.product.create({
    data: {
      ...input,
      customization: {
        create: {
          tools: DEFAULT_TOOLS as unknown as Prisma.InputJsonValue,
          limits: DEFAULT_LIMITS as unknown as Prisma.InputJsonValue,
        },
      },
    },
    include,
  });
  await audit(req, "product.create", "Product", row.id, { name: row.name });
  return toDto(row);
}

export async function update(req: Request, id: string, input: Partial<ProductInput>) {
  await getOrThrow(id);
  if (input.categoryId) await assertCategory(input.categoryId);
  const row = await prisma.product.update({ where: { id }, data: input, include });
  await audit(req, "product.update", "Product", id, input as Prisma.InputJsonValue);
  return toDto(row, true);
}

export async function setStatus(req: Request, id: string, status: PublishStatus) {
  const existing = await getOrThrow(id);
  if (status === "PUBLISHED") {
    const problems: string[] = [];
    if (!existing.variants.some((v) => v.active))
      problems.push("Add at least one active size variant");
    if (existing.basePrice <= 0) problems.push("Set a price");
    if (problems.length) throw AppError.unprocessable("Product cannot be published yet", problems);
  }
  const row = await prisma.product.update({ where: { id }, data: { status }, include });
  await audit(req, `product.${status.toLowerCase()}`, "Product", id);
  return toDto(row, true);
}

/** Soft delete — orders and designs keep referencing the product. */
export async function remove(req: Request, id: string) {
  await getOrThrow(id);
  await prisma.product.update({
    where: { id },
    data: { deletedAt: new Date(), status: "ARCHIVED", slug: `deleted-${id}` },
  });
  await audit(req, "product.delete", "Product", id);
}

/* Variants ------------------------------------------------------------------------------------ */

export async function createVariant(req: Request, productId: string, input: VariantInput) {
  await getOrThrow(productId);
  const v = await prisma.productVariant.create({ data: { ...input, productId } });
  await audit(req, "variant.create", "ProductVariant", v.id, { productId, sku: v.sku });
  return toVariantDto(v);
}

export async function updateVariant(
  req: Request,
  productId: string,
  variantId: string,
  input: Partial<VariantInput>,
) {
  await getVariantOrThrow(productId, variantId);
  const v = await prisma.productVariant.update({ where: { id: variantId }, data: input });
  await audit(req, "variant.update", "ProductVariant", v.id, input as Prisma.InputJsonValue);
  return toVariantDto(v);
}

export async function deleteVariant(req: Request, productId: string, variantId: string) {
  await getVariantOrThrow(productId, variantId);
  const refs = await prisma.orderItem.count({ where: { variantId } });
  if (refs) {
    // Referenced by orders: keep the row for history, hide it from sale.
    await prisma.productVariant.update({
      where: { id: variantId },
      data: {
        deletedAt: new Date(),
        active: false,
        sku: `DELETED-${variantId}`,
        size: `deleted-${variantId}`,
      },
    });
  } else {
    await prisma.cartItem.deleteMany({ where: { variantId } });
    await prisma.productVariant.delete({ where: { id: variantId } });
  }
  await audit(req, "variant.delete", "ProductVariant", variantId, { productId });
}

/* Images -------------------------------------------------------------------------------------- */

export async function addImage(
  req: Request,
  productId: string,
  file: Express.Multer.File,
  alt: string,
) {
  await getOrThrow(productId);
  const asset = await storeAsset({
    kind: "IMAGE",
    buffer: file.buffer,
    originalName: file.originalname,
    userId: req.user?.id,
  });
  const max = await prisma.productImage.aggregate({
    where: { productId },
    _max: { sortOrder: true },
  });
  const img = await prisma.productImage.create({
    data: { productId, assetId: asset.id, alt, sortOrder: (max._max.sortOrder ?? -1) + 1 },
  });
  await audit(req, "product.image_add", "Product", productId, { imageId: img.id });
  return { id: img.id, url: assetUrl(asset), alt: img.alt, sortOrder: img.sortOrder };
}

export async function deleteImage(req: Request, productId: string, imageId: string) {
  const img = await prisma.productImage.findFirst({ where: { id: imageId, productId } });
  if (!img) throw AppError.notFound("Image");
  await prisma.productImage.delete({ where: { id: imageId } }); // the asset itself is retained
  await audit(req, "product.image_delete", "Product", productId, { imageId });
}

/* Helpers ------------------------------------------------------------------------------------- */

export async function getOrThrow(id: string) {
  const row = await prisma.product.findFirst({ where: { id, deletedAt: null }, include });
  if (!row) throw AppError.notFound("Product");
  return row;
}

async function getVariantOrThrow(productId: string, variantId: string) {
  const v = await prisma.productVariant.findFirst({
    where: { id: variantId, productId, deletedAt: null },
  });
  if (!v) throw AppError.notFound("Variant");
  return v;
}

async function assertCategory(id: string) {
  const c = await prisma.category.findFirst({ where: { id, deletedAt: null } });
  if (!c) throw AppError.badRequest("Category does not exist");
}
