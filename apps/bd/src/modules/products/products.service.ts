import type { Prisma } from "@prisma/client";
import {
  STANDARD_SIZES,
  modelIdOfGarment,
  type ProductConfiguration,
  type ProductDetailDto,
  type ProductFacetsDto,
  type ProductFacetsQuery,
  type ProductListQuery,
  type ProductSummaryDto,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { assetUrl } from "../assets/asset.service";
import { resolveAssetUrls } from "../customization/configuration.builder";
import { modelConfiguration } from "../studio/studio.service";

const publicWhere: Prisma.ProductWhereInput = {
  status: "PUBLISHED",
  deletedAt: null,
  category: { deletedAt: null, status: "PUBLISHED" },
};

const summaryInclude = {
  category: { select: { id: true, name: true, slug: true } },
  images: { include: { asset: true }, orderBy: { sortOrder: "asc" }, take: 1 },
  variants: {
    where: { deletedAt: null, active: true },
    select: { size: true, stock: true, sortOrder: true },
  },
  releases: { orderBy: { version: "desc" }, take: 1, select: { version: true, snapshot: true } },
} satisfies Prisma.ProductInclude;
type SummaryRow = Prisma.ProductGetPayload<{ include: typeof summaryInclude }>;

/** Garment colours a buyer can choose: the first zone's palette of the published configuration. */
function garmentColors(p: Pick<SummaryRow, "releases">) {
  const snap = p.releases[0]?.snapshot as unknown as ProductConfiguration | undefined;
  const zone = snap?.zones?.[0];
  if (!snap || !zone) return [];
  return zone.colorIds.flatMap((id) => {
    const c = snap.colors.find((x) => x.id === id);
    return c ? [{ id: c.id, name: c.name, hex: c.hex }] : [];
  });
}

const sizeRank = (size: string) => {
  const i = (STANDARD_SIZES as readonly string[]).indexOf(size.toUpperCase());
  return i < 0 ? STANDARD_SIZES.length : i;
};

const toSummary = (p: SummaryRow): ProductSummaryDto => {
  const img = p.images[0];
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    basePrice: p.basePrice,
    compareAtPrice:
      p.compareAtPrice !== null && p.compareAtPrice > p.basePrice ? p.compareAtPrice : null,
    currency: p.currency,
    featured: p.featured,
    category: p.category,
    image: img
      ? { id: img.id, url: assetUrl(img.asset), alt: img.alt, sortOrder: img.sortOrder }
      : null,
    customizable: p.releases.length > 0,
    inStock: p.variants.some((v) => v.stock > 0),
    colors: garmentColors(p),
    sizes: [...p.variants]
      .sort((a, b) => a.sortOrder - b.sortOrder || sizeRank(a.size) - sizeRank(b.size))
      .map((v) => v.size),
  };
};

const SORT: Record<ProductListQuery["sort"], (a: CatalogueEntry, b: CatalogueEntry) => number> = {
  newest: (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  "price-asc": (a, b) => a.summary.basePrice - b.summary.basePrice || byName(a, b),
  "price-desc": (a, b) => b.summary.basePrice - a.summary.basePrice || byName(a, b),
  name: (a, b) => byName(a, b),
};
const byName = (a: CatalogueEntry, b: CatalogueEntry) =>
  a.summary.name.localeCompare(b.summary.name, "mn");

interface CatalogueEntry {
  summary: ProductSummaryDto;
  createdAt: Date;
  inStockSizes: Set<string>;
}

/**
 * The public catalogue within a search + category scope. Filters, facets and paging then run in
 * memory: colours live in the published configuration snapshot (JSON), and a university shop
 * has tens of products. Revisit (denormalised colour/size columns) beyond ~1,000 products.
 */
async function catalogue(scope: ProductFacetsQuery & { featured?: boolean; slugs?: string[] }) {
  const where: Prisma.ProductWhereInput = {
    ...publicWhere,
    ...(scope.category
      ? { category: { ...(publicWhere.category as object), slug: scope.category } }
      : {}),
    ...(scope.featured !== undefined ? { featured: scope.featured } : {}),
    ...(scope.slugs?.length ? { slug: { in: scope.slugs } } : {}),
    ...(scope.q
      ? {
          OR: [
            { name: { contains: scope.q, mode: "insensitive" } },
            { description: { contains: scope.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const rows = await prisma.product.findMany({ where, include: summaryInclude });
  return rows.map((p): CatalogueEntry => ({
    summary: toSummary(p),
    createdAt: p.createdAt,
    inStockSizes: new Set(p.variants.filter((v) => v.stock > 0).map((v) => v.size)),
  }));
}

export async function list(query: ProductListQuery) {
  const entries = (await catalogue(query)).filter(({ summary: p, inStockSizes }) => {
    if (query.colors.length && !p.colors.some((c) => query.colors.includes(c.id))) return false;
    if (query.sizes.length && !query.sizes.some((s) => inStockSizes.has(s))) return false;
    if (query.minPrice !== undefined && p.basePrice < query.minPrice) return false;
    if (query.maxPrice !== undefined && p.basePrice > query.maxPrice) return false;
    if (query.onSale && p.compareAtPrice === null) return false;
    if (query.inStock && !p.inStock) return false;
    return true;
  });
  entries.sort(SORT[query.sort]);
  const start = (query.page - 1) * query.pageSize;
  return {
    rows: entries.slice(start, start + query.pageSize).map((e) => e.summary),
    total: entries.length,
  };
}

/** Filter options with counts, for the shop sidebar. */
export async function facets(scope: ProductFacetsQuery): Promise<ProductFacetsDto> {
  const entries = await catalogue(scope);
  const colors = new Map<string, ProductFacetsDto["colors"][number]>();
  const sizes = new Map<string, number>();
  for (const { summary: p, inStockSizes } of entries) {
    for (const c of p.colors) {
      const cur = colors.get(c.id) ?? { ...c, count: 0 };
      cur.count += 1;
      colors.set(c.id, cur);
    }
    for (const s of inStockSizes) sizes.set(s, (sizes.get(s) ?? 0) + 1);
  }
  const prices = entries.map((e) => e.summary.basePrice);
  return {
    colors: [...colors.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    sizes: [...sizes]
      .map(([size, count]) => ({ size, count }))
      .sort((a, b) => sizeRank(a.size) - sizeRank(b.size) || a.size.localeCompare(b.size)),
    price: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
    onSale: entries.filter((e) => e.summary.compareAtPrice !== null).length,
    inStock: entries.filter((e) => e.summary.inStock).length,
    total: entries.length,
  };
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
    ...toSummary({ ...p, images: p.images.slice(0, 1) }),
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
  const modelId = modelIdOfGarment(idOrSlug);
  if (modelId) {
    const config = await modelConfiguration(modelId);
    if (version && version !== config.version) throw AppError.notFound("Published configuration");
    return config;
  }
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
