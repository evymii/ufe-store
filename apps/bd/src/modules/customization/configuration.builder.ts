import type { Prisma } from "@prisma/client";
import {
  anchorSchema,
  DEFAULT_LIMITS,
  DEFAULT_TOOLS,
  customizationLimitsSchema,
  editorToolsSchema,
  type ConfiguredAnchor,
  type ConfiguredRegion,
  type CustomizationLimits,
  type EditorTools,
  type ProductConfiguration,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { storage } from "../../storage/storage";
import { parsePresets } from "../models/models.service";

export const draftInclude = {
  customization: { include: { model: { include: { asset: true } } } },
  zones: {
    orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
    include: { colors: { orderBy: { sortOrder: "asc" }, include: { color: true } } },
  },
  regions: { orderBy: [{ sortOrder: "asc" }, { key: "asc" }] },
  logos: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { logo: { include: { asset: true, colors: true } } },
  },
  fonts: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { font: { include: { asset: true } } },
  },
  colors: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { color: true } },
} satisfies Prisma.ProductInclude;

export type DraftRow = Prisma.ProductGetPayload<{ include: typeof draftInclude }>;

export function readTools(json: unknown): EditorTools {
  const r = editorToolsSchema.safeParse(json);
  return r.success ? r.data : DEFAULT_TOOLS;
}
/** A region's stored spots; malformed entries (never written by the API) are dropped. */
export function readAnchors(json: unknown): ConfiguredAnchor[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((a) => {
    const r = anchorSchema.safeParse(a);
    return r.success ? [r.data] : [];
  });
}
export function readLimits(json: unknown): CustomizationLimits {
  const r = customizationLimitsSchema.safeParse(json);
  return r.success ? r.data : DEFAULT_LIMITS;
}

export interface Candidate {
  configuration: ProductConfiguration;
  errors: string[];
  warnings: string[];
}

/**
 * Resolves a product's draft customisation into the configuration that publishing would
 * produce, and lists anything that blocks publishing. Only published, non-deleted logos,
 * fonts and colours are included.
 */
export async function buildConfigurationCandidate(productId: string): Promise<Candidate> {
  const p = await prisma.product.findFirst({
    where: { id: productId, deletedAt: null },
    include: draftInclude,
  });
  if (!p) throw AppError.notFound("Product");
  return buildFromDraft(p);
}

export function buildFromDraft(p: DraftRow): Candidate {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cfg = p.customization;
  const tools = readTools(cfg?.tools);
  const limits = readLimits(cfg?.limits);
  const model = cfg?.model && !cfg.model.deletedAt ? cfg.model : null;

  if (!model) errors.push("Assign a 3D model");
  else if (model.status !== "VALID") errors.push(`Model “${model.name}” has not passed validation`);
  const meshNames = new Set(model?.meshNames ?? []);

  const isLive = (x: { status: string; deletedAt: Date | null }) =>
    x.status === "PUBLISHED" && !x.deletedAt;

  const colors = p.colors.filter((pc) => isLive(pc.color)).map((pc) => pc.color);
  const skippedColors = p.colors.length - colors.length;
  if (skippedColors)
    warnings.push(`${skippedColors} assigned colour(s) are not published and will be skipped`);

  const zones = p.zones.map((z) => {
    const zoneColors = z.colors.filter((zc) => isLive(zc.color)).map((zc) => zc.color);
    for (const m of z.meshNames)
      if (model && !meshNames.has(m))
        errors.push(`Zone “${z.label}” references mesh “${m}” which is not in the model`);
    if (zoneColors.length === 0) errors.push(`Zone “${z.label}” has no published colours`);
    let defaultColorId = z.defaultColorId;
    if (!defaultColorId || !zoneColors.some((c) => c.id === defaultColorId)) {
      if (zoneColors.length)
        warnings.push(`Zone “${z.label}” default colour falls back to “${zoneColors[0]!.name}”`);
      defaultColorId = zoneColors[0]?.id ?? null;
    }
    return {
      key: z.key,
      label: z.label,
      meshNames: z.meshNames,
      defaultColorId,
      colorIds: zoneColors.map((c) => c.id),
      colors: zoneColors,
    };
  });
  if (zones.length === 0) errors.push("Define at least one colour zone");
  if (model) {
    const covered = new Set(zones.flatMap((z) => z.meshNames));
    const uncovered = [...meshNames].filter((m) => !covered.has(m));
    if (uncovered.length)
      warnings.push(`Meshes without a zone keep their original material: ${uncovered.join(", ")}`);
  }

  // Every colour referenced by zones or logo tints must be in the snapshot's palette.
  const palette = new Map(colors.map((c) => [c.id, c]));
  for (const z of zones) for (const c of z.colors) palette.set(c.id, c);

  const logos = p.logos
    .filter((pl) => isLive(pl.logo))
    .map(({ logo }) => {
      const colorIds = logo.tintable
        ? logo.colors.map((c) => c.colorId).filter((id) => palette.has(id))
        : [];
      return {
        id: logo.id,
        name: logo.name,
        description: logo.description,
        url: logo.asset.storageKey,
        aspectRatio: logo.aspectRatio,
        tintable: logo.tintable,
        colorIds,
      };
    });
  if (p.logos.length !== logos.length)
    warnings.push(
      `${p.logos.length - logos.length} assigned logo(s) are not published and will be skipped`,
    );

  const fonts = p.fonts
    .filter((pf) => isLive(pf.font))
    .map(({ font }) => ({
      id: font.id,
      family: font.family,
      displayName: font.displayName,
      weight: font.weight,
      style: (font.style === "italic" ? "italic" : "normal") as "normal" | "italic",
      url: font.asset.storageKey,
    }));
  if (p.fonts.length !== fonts.length)
    warnings.push(
      `${p.fonts.length - fonts.length} assigned font(s) are not published and will be skipped`,
    );

  const regions: ConfiguredRegion[] = p.regions.map((r) => {
    if (model && !meshNames.has(r.meshName))
      errors.push(`Region “${r.label}” targets mesh “${r.meshName}” which is not in the model`);
    const anchors = readAnchors(r.anchors);
    return {
      id: r.id,
      key: r.key,
      label: r.label,
      meshName: r.meshName,
      uvMin: [r.uMin, r.vMin],
      uvMax: [r.uMax, r.vMax],
      allowedTypes: r.allowedTypes.filter(
        (t): t is "logo" | "text" => t === "logo" || t === "text",
      ),
      maxElements: r.maxElements,
      // Only written when set, so snapshots without spots stay byte-identical to older ones.
      ...(anchors.length ? { anchors } : {}),
    };
  });

  if (tools.logos) {
    if (!logos.length) errors.push("Logo tool is enabled but no published logos are assigned");
    if (!regions.some((r) => r.allowedTypes.includes("logo")))
      errors.push("Logo tool is enabled but no placement region allows logos");
  }
  if (tools.text) {
    if (!fonts.length) errors.push("Text tool is enabled but no published fonts are assigned");
    if (!colors.length)
      errors.push("Text tool is enabled but no published colours are assigned for text");
    if (!regions.some((r) => r.allowedTypes.includes("text")))
      errors.push("Text tool is enabled but no placement region allows text");
  }
  if (!tools.colors && !tools.logos && !tools.text) errors.push("Enable at least one editor tool");

  const configuration: ProductConfiguration = {
    productId: p.id,
    productSlug: p.slug,
    productName: p.name,
    version: 0,
    publishedAt: new Date(0).toISOString(),
    model: model
      ? {
          id: model.id,
          version: model.version,
          url: model.asset.storageKey,
          meshNames: model.meshNames,
          cameraPresets: parsePresets(model.cameraPresets),
        }
      : { id: "", version: 0, url: "", meshNames: [], cameraPresets: parsePresets(null) },
    zones: zones.map(({ colors: _c, ...z }) => z),
    tools,
    logos,
    fonts,
    colors: [...palette.values()].map((c) => ({ id: c.id, name: c.name, hex: c.hex })),
    regions,
    limits,
  };

  return { configuration, errors, warnings };
}

/**
 * Snapshots store asset *storage keys* (not absolute URLs) so they survive CDN/host changes.
 * Call this before sending a snapshot to a client.
 */
export function resolveAssetUrls(config: ProductConfiguration): ProductConfiguration {
  const abs = (u: string) => (/^https?:\/\//.test(u) || u === "" ? u : storage.publicUrl(u));
  return {
    ...config,
    model: { ...config.model, url: abs(config.model.url) },
    logos: config.logos.map((l) => ({ ...l, url: abs(l.url) })),
    fonts: config.fonts.map((f) => ({ ...f, url: abs(f.url) })),
  };
}

/** Canonical JSON (sorted keys) so jsonb key re-ordering does not produce false diffs. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Compares a candidate with a stored snapshot, ignoring version metadata. */
export function snapshotsEqual(candidate: ProductConfiguration, snapshot: unknown): boolean {
  const strip = (c: unknown) => {
    const { version: _v, publishedAt: _p, ...rest } = (c ?? {}) as ProductConfiguration;
    return canonical(rest);
  };
  return strip(candidate) === strip(snapshot);
}
