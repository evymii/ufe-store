import type { Prisma } from "@prisma/client";
import type {
  ProductConfiguration,
  ProductDetailDto,
  ProductListQuery,
  ProductSummaryDto,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { assetUrl } from "../assets/asset.service";
import { resolveAssetUrls } from "../customization/configuration.builder";

const publicWhere: Prisma.ProductWhereInput = {
  status: "PUBLISHED",
  deletedAt: null,
  category: { deletedAt: null, status: "PUBLISHED" },
};

const summaryInclude = {
  category: { select: { id: true, name: true, slug: true } },
  images: { include: { asset: true }, orderBy: { sortOrder: "asc" }, take: 1 },
  variants: { where: { deletedAt: null, active: true }, select: { stock: true } },
  releases: { orderBy: { version: "desc" }, take: 1, select: { version: true } },
} satisfies Prisma.ProductInclude;
type SummaryRow = Prisma.ProductGetPayload<{ include: typeof summaryInclude }>;

const toSummary = (p: SummaryRow): ProductSummaryDto => {
  const img = p.images[0];
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    basePrice: p.basePrice,
    currency: p.currency,
    featured: p.featured,
    category: p.category,
    image: img
      ? { id: img.id, url: assetUrl(img.asset), alt: img.alt, sortOrder: img.sortOrder }
      : null,
    customizable: p.releases.length > 0,
    inStock: p.variants.some((v) => v.stock > 0),
  };
};

const ORDER: Record<ProductListQuery["sort"], Prisma.ProductOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }],
  "price-asc": [{ basePrice: "asc" }, { name: "asc" }],
  "price-desc": [{ basePrice: "desc" }, { name: "asc" }],
  name: [{ name: "asc" }],
};

export async function list(query: ProductListQuery) {
  const where: Prisma.ProductWhereInput = {
    ...publicWhere,
    ...(query.category
      ? { category: { ...(publicWhere.category as object), slug: query.category } }
      : {}),
    ...(query.featured !== undefined ? { featured: query.featured } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { description: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: summaryInclude,
      orderBy: ORDER[query.sort],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.product.count({ where }),
  ]);
  return { rows: rows.map(toSummary), total };
}

export async function getBySlug(slug: string): Promise<ProductDetailDto> {
  const p = await prisma.product.findFirst({
    where: { ...publicWhere, slug },
    include: {
      ...summaryInclude,
      images: { include: { asset: true }, orderBy: { sortOrder: "asc" } },
      variants: { where: { deletedAt: null, active: true }, orderBy: [{ sortOrder: "asc" }] },
      releases: {
        orderBy: { version: "desc" },
        take: 1,
        select: { version: true, snapshot: true },
      },
    },
  });
  if (!p) throw AppError.notFound("Product");
  const release = p.releases[0];
  return {
    ...toSummary({ ...p, images: p.images.slice(0, 1), releases: p.releases }),
    description: p.description,
    images: p.images.map((i) => ({
      id: i.id,
      url: assetUrl(i.asset),
      alt: i.alt,
      sortOrder: i.sortOrder,
    })),
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      size: v.size,
      priceDelta: v.priceDelta,
      sortOrder: v.sortOrder,
      active: v.active,
      available: v.stock > 0,
    })),
    configurationVersion: release?.version ?? null,
    posterModelUrl: release
      ? resolveAssetUrls(release.snapshot as unknown as ProductConfiguration).model.url || null
      : null,
  };
}

/**
 * Returns a published configuration snapshot. Without `version` the latest release is
 * returned; designs re-open against the exact version they were created with.
 */
export async function getConfiguration(
  idOrSlug: string,
  version?: number,
): Promise<ProductConfiguration> {
  const product = await prisma.product.findFirst({
    where: { ...publicWhere, OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true },
  });
  if (!product) throw AppError.notFound("Product");
  const release = await prisma.configurationRelease.findFirst({
    where: { productId: product.id, ...(version ? { version } : {}) },
    orderBy: { version: "desc" },
  });
  if (!release) throw AppError.notFound("Published configuration");
  return resolveAssetUrls(release.snapshot as unknown as ProductConfiguration);
}
