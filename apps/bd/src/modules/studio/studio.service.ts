import {
  DEFAULT_LIMITS,
  DEFAULT_TOOLS,
  modelGarmentId,
  modelGarmentSlug,
  isPublicModelSource,
  type PublicModelSource,
  type ConfiguredRegion,
  type ConfiguredZone,
  type ProductConfiguration,
  type StudioGarmentDto,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { resolveAssetUrls } from "../customization/configuration.builder";
import { parsePresets } from "../models/models.service";

/** Parts that are trimmings, not print surfaces. */
const NOT_PRINTABLE =
  /lining|inside|inner|aglet|drawstring|cord|string|zip|button|eyelet|label|tag|seam|stitch/i;
/** Side words dropped when grouping parts, so a left and a right sleeve are one colour choice. */
const SIDE_WORDS = /left|right|centre|center/gi;

/** Mongolian names for the usual garment parts; anything else keeps its model name. */
const PART_NAMES: [RegExp, string][] = [
  [/^hood ?lining$|^lining$|^inside/, "Доторлогоо"],
  [/^drawstrings?$|^cords?$/, "Оосор"],
  [/^aglets?$/, "Оосрын үзүүр"],
  [/^cuffs?$/, "Ханцуйн төгсгөл"],
  [/^sleeves?$/, "Ханцуй"],
  [/^hood$/, "Малгай"],
  [/^pocket$/, "Халаас"],
  [/^waistband$|^hem$|^rib$/, "Доод хормой"],
  [/^collar$|^neck/, "Зах"],
  [/^back$/, "Ар тал"],
  [/^front$|^body$/, "Их бие"],
  [/^zip(per)?$/, "Цахилгаан"],
];

const words = (name: string) =>
  name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .trim();
const label = (name: string) => {
  const w = words(name).toLowerCase();
  const known = PART_NAMES.find(([re]) => re.test(w));
  return known ? known[1] : w.charAt(0).toUpperCase() + w.slice(1);
};
const keyOf = (name: string) =>
  words(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "part";

/**
 * Colour zones for a model without a product: its parts grouped by name without side words
 * (`LeftSleeve` + `RightSleeve` → “Sleeve”, `HoodLeft` + `HoodCenter` → “Hood”), in model order.
 */
export function zonesFromMeshes(
  meshNames: string[],
): { key: string; label: string; meshNames: string[] }[] {
  const groups = new Map<string, { key: string; label: string; meshNames: string[] }>();
  for (const mesh of meshNames) {
    const base = mesh.replace(SIDE_WORDS, "").replace(/^[_\-.\s]+|[_\-.\s]+$/g, "") || mesh;
    const key = keyOf(base);
    const group = groups.get(key) ?? { key, label: label(base), meshNames: [] };
    group.meshNames.push(mesh);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** “LeftSleeve” → “Ханцуй (зүүн)”: the part's name, plus the side when there is one. */
function regionLabel(mesh: string) {
  const side = /left/i.test(mesh) ? " (зүүн)" : /right/i.test(mesh) ? " (баруун)" : "";
  return label(mesh.replace(SIDE_WORDS, "") || mesh) + side;
}

/** Print areas for a model without a product: every printable part, whole surface. */
export function regionsFromMeshes(modelId: string, meshNames: string[]): ConfiguredRegion[] {
  return meshNames
    .filter((m) => !NOT_PRINTABLE.test(m))
    .map((m) => ({
      id: `${modelId}:${m}`,
      key: keyOf(m),
      label: regionLabel(m),
      meshName: m,
      uvMin: [0, 0],
      uvMax: [1, 1],
      allowedTypes: ["logo", "text"],
      maxElements: 3,
    }));
}

const live = { status: "PUBLISHED", deletedAt: null } as const;

/**
 * The 3D setup of a published model that has no product: every part colourable with the store's
 * published colours, logos and text on every printable part. Its version follows the model's, so
 * designs saved on it stay valid until the model file changes.
 */
export async function modelConfiguration(modelId: string): Promise<ProductConfiguration> {
  const model = await prisma.productModel.findFirst({
    where: { id: modelId, deletedAt: null, status: "VALID" },
    include: { asset: true },
  });
  if (!model) throw AppError.notFound("3D model");
  const [colors, logos, fonts] = await Promise.all([
    prisma.color.findMany({ where: live, orderBy: { createdAt: "asc" } }),
    prisma.logo.findMany({
      where: live,
      include: { asset: true, colors: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.font.findMany({ where: live, include: { asset: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const palette = new Set(colors.map((c) => c.id));
  const defaultColorId = colors[0]?.id ?? null;
  const zones: ConfiguredZone[] = zonesFromMeshes(model.meshNames).map((z) => ({
    ...z,
    defaultColorId,
    colorIds: colors.map((c) => c.id),
  }));

  return resolveAssetUrls({
    productId: modelGarmentId(model.id),
    productSlug: modelGarmentSlug(model.id),
    productName: model.name,
    version: model.version,
    publishedAt: model.updatedAt.toISOString(),
    model: {
      id: model.id,
      version: model.version,
      url: model.asset.storageKey,
      meshNames: model.meshNames,
      cameraPresets: parsePresets(model.cameraPresets),
    },
    zones,
    tools: { ...DEFAULT_TOOLS, logos: logos.length > 0, text: fonts.length > 0 },
    logos: logos.map((l) => ({
      id: l.id,
      name: l.name,
      description: l.description,
      url: l.asset.storageKey,
      aspectRatio: l.aspectRatio,
      tintable: l.tintable,
      colorIds: l.tintable ? l.colors.map((c) => c.colorId).filter((id) => palette.has(id)) : [],
    })),
    fonts: fonts.map((f) => ({
      id: f.id,
      family: f.family,
      displayName: f.displayName,
      weight: f.weight,
      style: f.style === "italic" ? "italic" : "normal",
      url: f.asset.storageKey,
    })),
    colors: colors.map((c) => ({ id: c.id, name: c.name, hex: c.hex })),
    regions: regionsFromMeshes(model.id, model.meshNames),
    limits: DEFAULT_LIMITS,
  });
}

const toSource = (value: string | null): PublicModelSource | null =>
  isPublicModelSource(value) ? value : null;

/**
 * Everything the studio can open: products with a published 3D setup (orderable), then
 * published models no such product uses (design and save only).
 */
export async function listGarments(): Promise<StudioGarmentDto[]> {
  const products = await prisma.product.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      category: { deletedAt: null, status: "PUBLISHED" },
      releases: { some: {} },
    },
    include: {
      category: { select: { slug: true } },
      variants: {
        where: { deletedAt: null, active: true },
        orderBy: { sortOrder: "asc" },
        select: { size: true },
      },
      releases: { orderBy: { version: "desc" }, take: 1, select: { snapshot: true } },
    },
    orderBy: [{ featured: "desc" }, { createdAt: "asc" }],
  });
  const modelOf = (p: (typeof products)[number]) =>
    (p.releases[0]?.snapshot as Partial<ProductConfiguration> | undefined)?.model?.id ?? null;
  const usedModels = products.map(modelOf).filter((id): id is string => !!id);
  const models = await prisma.productModel.findMany({
    where: { deletedAt: null, status: "VALID" },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, publicSource: true },
  });
  const sourceOf = new Map(models.map((m) => [m.id, toSource(m.publicSource)]));
  return [
    ...products.map((p) => ({
      slug: p.slug,
      name: p.name,
      source: sourceOf.get(modelOf(p) ?? "") ?? null,
      product: {
        id: p.id,
        slug: p.slug,
        categorySlug: p.category.slug,
        basePrice: p.basePrice,
        currency: p.currency,
        sizes: p.variants.map((v) => v.size),
      },
    })),
    ...models
      .filter((m) => !usedModels.includes(m.id))
      .map((m) => ({
        slug: modelGarmentSlug(m.id),
        name: m.name,
        source: toSource(m.publicSource),
        product: null,
      })),
  ];
}
