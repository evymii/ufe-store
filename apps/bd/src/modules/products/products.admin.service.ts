import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import {
  DEFAULT_LIMITS,
  DEFAULT_TOOLS,
  makeVariantSku,
  type AdminProductDto,
  type ProductCreateInput,
  type ProductInput,
  type ProductReadinessDto,
  type PublishStatus,
  type ReadinessItem,
  type VariantDto,
  type VariantInput,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";
import { assetUrl, storeAsset } from "../assets/asset.service";
import {
  buildConfigurationCandidate,
  buildFromDraft,
  draftInclude,
  snapshotsEqual,
  type Candidate,
} from "../customization/configuration.builder";
import { copyCustomizationInTx, publishInTx } from "../customization/customization.service";

type Db = Prisma.TransactionClient;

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
    compareAtPrice: p.compareAtPrice,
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

/**
 * Creates a draft product in one step: details, the size run with opening stock, and either the
 * default customisation settings or a copy of another product's 3D setup.
 */
/** A sale price only makes sense above the selling price. */
function assertSalePrice(basePrice: number, compareAtPrice: number | null | undefined) {
  if (compareAtPrice != null && compareAtPrice <= basePrice)
    throw AppError.badRequest("Compare-at price must be higher than the price", [
      { path: "compareAtPrice", message: "Must be higher than the price (or empty for no sale)" },
    ]);
}

export async function create(req: Request, input: ProductCreateInput) {
  const { sizes, templateProductId, ...details } = input;
  await assertCategory(details.categoryId);
  assertSalePrice(details.basePrice, details.compareAtPrice);
  const row = await prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        ...details,
        ...(templateProductId
          ? {}
          : {
              customization: {
                create: {
                  tools: DEFAULT_TOOLS as unknown as Prisma.InputJsonValue,
                  limits: DEFAULT_LIMITS as unknown as Prisma.InputJsonValue,
                },
              },
            }),
      },
    });
    for (const [i, s] of sizes.entries())
      await tx.productVariant.create({
        data: {
          productId: product.id,
          size: s.size,
          stock: s.stock,
          sortOrder: i,
          sku: await uniqueSku(tx, makeVariantSku(details.slug, s.size)),
        },
      });
    if (templateProductId) await copyCustomizationInTx(tx, templateProductId, product.id);
    await audit(
      req,
      "product.create",
      "Product",
      product.id,
      { name: product.name, sizes: sizes.map((s) => s.size), templateProductId },
      tx,
    );
    return tx.product.findUniqueOrThrow({ where: { id: product.id }, include });
  });
  return toDto(row, true);
}

export async function update(req: Request, id: string, input: Partial<ProductInput>) {
  await getOrThrow(id);
  if (input.categoryId) await assertCategory(input.categoryId);
  if (input.basePrice !== undefined || input.compareAtPrice !== undefined) {
    const current = await prisma.product.findUnique({
      where: { id },
      select: { basePrice: true, compareAtPrice: true },
    });
    if (current)
      assertSalePrice(
        input.basePrice ?? current.basePrice,
        input.compareAtPrice !== undefined ? input.compareAtPrice : current.compareAtPrice,
      );
  }
  const row = await prisma.product.update({ where: { id }, data: input, include });
  await audit(req, "product.update", "Product", id, input as Prisma.InputJsonValue);
  return toDto(row, true);
}

export async function setStatus(req: Request, id: string, status: PublishStatus) {
  const existing = await getOrThrow(id);
  if (status === "PUBLISHED") {
    const problems = productProblems(existing);
    if (problems.length) throw AppError.unprocessable("Product cannot be published yet", problems);
  }
  const row = await prisma.product.update({ where: { id }, data: { status }, include });
  await audit(req, `product.${status.toLowerCase()}`, "Product", id);
  return toDto(row, true);
}

/* Go live ------------------------------------------------------------------------------------- */

const readinessInclude = { ...include, ...draftInclude } satisfies Prisma.ProductInclude;
type ReadinessRow = Prisma.ProductGetPayload<{ include: typeof readinessInclude }>;

/**
 * Blocking problems of the product itself (independent of its 3D setup). Customers buy from the
 * photos, so a product needs at least one before it is sold; the 3D editor is an optional extra.
 */
function productProblems(p: Pick<ProductRow, "basePrice" | "variants" | "images">): string[] {
  const problems: string[] = [];
  if (!p.variants.some((v) => v.active)) problems.push("Add at least one active size variant");
  if (p.basePrice <= 0) problems.push("Set a price");
  if (p.images.length === 0) problems.push("Add at least one photo");
  return problems;
}

function assess(p: ReadinessRow, candidate: Candidate): ProductReadinessDto {
  const latest = p.releases[0];
  const started = !!p.customization?.modelId || p.zones.length > 0 || !!latest;
  const upToDate = !!latest && snapshotsEqual(candidate.configuration, latest.snapshot);
  const customization = !started ? "none" : upToDate ? "live" : "draft";
  const configOk = candidate.errors.length === 0;
  const activeSizes = p.variants.filter((v) => v.active);
  const stock = activeSizes.reduce((n, v) => n + v.stock, 0);

  const items: ReadinessItem[] = [
    {
      key: "price",
      ok: p.basePrice > 0,
      required: true,
      message: p.basePrice > 0 ? "Price set" : "Set a price",
    },
    {
      key: "sizes",
      ok: activeSizes.length > 0,
      required: true,
      message: activeSizes.length
        ? `${activeSizes.length} size${activeSizes.length > 1 ? "s" : ""} · ${stock} in stock`
        : "Add at least one size",
    },
    {
      key: "photos",
      ok: p.images.length > 0,
      required: true,
      message: p.images.length
        ? `${p.images.length} photo${p.images.length > 1 ? "s" : ""}`
        : "Add at least one photo — customers buy from the photos",
    },
    {
      key: "customization",
      ok: !started || configOk,
      required: started,
      message: !started
        ? "No 3D editor — sold from the photos only (optional)"
        : !configOk
          ? (candidate.errors[0] ?? "Finish the 3D setup")
          : upToDate
            ? `3D customisation v${latest!.version} live`
            : latest
              ? `3D changes ready to release as v${latest.version + 1}`
              : "3D customisation ready to release",
    },
  ];
  const canGoLive = items.every((i) => i.ok || !i.required);
  return {
    canGoLive,
    live: p.status === "PUBLISHED" && customization !== "draft",
    status: p.status,
    customization,
    items,
    errors: started ? candidate.errors : [],
    warnings: started ? candidate.warnings : [],
  };
}

async function loadForReadiness(db: Db | typeof prisma, id: string) {
  const row = await db.product.findFirst({
    where: { id, deletedAt: null },
    include: readinessInclude,
  });
  if (!row) throw AppError.notFound("Product");
  return row;
}

export async function readiness(id: string): Promise<ProductReadinessDto> {
  const p = await loadForReadiness(prisma, id);
  return assess(p, buildFromDraft(p));
}

/**
 * Makes a product fully live in one atomic step: releases the 3D customisation when the draft
 * differs from the live version, then publishes the product. Safe to retry — a product that is
 * already live is left as it is.
 */
export async function goLive(req: Request, id: string): Promise<ProductReadinessDto> {
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
      const p = await loadForReadiness(tx, id);
      const r = assess(p, buildFromDraft(p));
      if (!r.canGoLive)
        throw AppError.unprocessable("Product cannot go live yet", [
          ...r.items.filter((i) => i.required && !i.ok).map((i) => i.message),
          ...r.errors.slice(1),
        ]);
      if (r.customization === "draft") await publishInTx(tx, req, id);
      if (p.status !== "PUBLISHED") {
        await tx.product.update({ where: { id }, data: { status: "PUBLISHED" } });
        await audit(req, "product.published", "Product", id, undefined, tx);
      }
    },
    { timeout: 15_000 },
  );
  return readiness(id);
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
  const product = await getOrThrow(productId);
  const sku = input.sku ?? (await uniqueSku(prisma, makeVariantSku(product.slug, input.size)));
  const v = await prisma.productVariant.create({ data: { ...input, sku, productId } });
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

/** A SKU not used by any variant (deleted products keep their variants' SKUs for history). */
async function uniqueSku(tx: Db | typeof prisma, base: string) {
  const taken = new Set(
    (
      await tx.productVariant.findMany({
        where: { sku: { startsWith: base } },
        select: { sku: true },
      })
    ).map((v) => v.sku),
  );
  let sku = base;
  for (let n = 2; taken.has(sku); n++) sku = `${base.slice(0, 40 - String(n).length - 1)}-${n}`;
  return sku;
}

async function assertCategory(id: string) {
  const c = await prisma.category.findFirst({ where: { id, deletedAt: null } });
  if (!c) throw AppError.badRequest("Category does not exist");
}
