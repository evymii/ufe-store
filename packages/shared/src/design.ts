import { z } from "zod";
import { TEXT_ALIGNS } from "./enums";
import {
  vec2Schema,
  vec3Schema,
  type ConfiguredRegion,
  type ProductConfiguration,
} from "./configuration";

/**
 * Design document — the persisted, versioned description of a customer's customization.
 *
 * It is plain JSON: no Three.js objects, no screenshots. Positions/normals are expressed in the
 * *local space of the target mesh* in the published GLB, so a design re-renders identically as
 * long as it is paired with the configuration version it was created against.
 *
 * `elements` order is the stacking order (last element renders on top).
 */

export const DESIGN_SCHEMA_VERSION = 1 as const;

const elementId = z.string().min(1).max(64);

const baseElementSchema = z.object({
  id: elementId,
  regionId: z.string().min(1),
  meshName: z.string().min(1),
  /** Anchor point on the surface (mesh-local coordinates, metres). */
  position: vec3Schema,
  /** Outward surface normal at the anchor (mesh-local, unit length). */
  normal: vec3Schema,
  /** UV coordinate of the anchor — used for server-side placement-region checks. */
  uv: vec2Schema,
  /** Rotation around the surface normal, in degrees. */
  rotation: z.number().min(-360).max(360),
  opacity: z.number().min(0.1).max(1),
  hidden: z.boolean().default(false),
  locked: z.boolean().default(false),
});

export const logoElementSchema = baseElementSchema.extend({
  type: z.literal("logo"),
  logoId: z.string().min(1),
  widthCm: z.number().positive(),
  tintColorId: z.string().min(1).nullable(),
});
export type LogoElement = z.infer<typeof logoElementSchema>;

export const textElementSchema = baseElementSchema.extend({
  type: z.literal("text"),
  text: z.string().min(1),
  fontId: z.string().min(1),
  /** Font size (em height of one line) in centimetres. */
  sizeCm: z.number().positive(),
  colorId: z.string().min(1),
  /** Extra space between letters, in em. */
  letterSpacing: z.number().min(-0.1).max(1),
  lineHeight: z.number().min(0.8).max(2),
  align: z.enum(TEXT_ALIGNS),
});
export type TextElement = z.infer<typeof textElementSchema>;

export const designElementSchema = z.discriminatedUnion("type", [
  logoElementSchema,
  textElementSchema,
]);
export type DesignElement = z.infer<typeof designElementSchema>;

export const designDocumentSchema = z.object({
  schemaVersion: z.literal(DESIGN_SCHEMA_VERSION),
  productId: z.string().min(1),
  configVersion: z.number().int().positive(),
  /** zoneKey → colorId */
  zoneColors: z.record(z.string(), z.string()),
  elements: z.array(designElementSchema).max(50),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type DesignDocument = z.infer<typeof designDocumentSchema>;

export interface DesignIssue {
  path: string;
  message: string;
}

const inRange = (v: number, r: { min: number; max: number }) =>
  v >= r.min - 1e-9 && v <= r.max + 1e-9;

/**
 * Validates a (structurally valid) design document against the published configuration it
 * claims to target. Shared by the editor (to block invalid actions) and the API (authoritative).
 */
export function validateDesignAgainstConfig(
  doc: DesignDocument,
  config: ProductConfiguration,
): DesignIssue[] {
  const issues: DesignIssue[] = [];
  const push = (path: string, message: string) => issues.push({ path, message });

  if (doc.productId !== config.productId) push("productId", "Загвар өөр бараанд хамаарна");
  if (doc.configVersion !== config.version)
    push(
      "configVersion",
      `Загвар тохиргооны v${doc.configVersion} хувилбарт зориулагдсан, одоогийнх v${config.version}`,
    );

  const zones = new Map(config.zones.map((z) => [z.key, z]));
  for (const [zoneKey, colorId] of Object.entries(doc.zoneColors)) {
    const zone = zones.get(zoneKey);
    if (!zone) push(`zoneColors.${zoneKey}`, "Тодорхойгүй хэсэг");
    else if (!config.tools.colors && colorId !== zone.defaultColorId)
      push(`zoneColors.${zoneKey}`, "Энэ барааны өнгийг өөрчлөх боломжгүй");
    else if (!zone.colorIds.includes(colorId))
      push(`zoneColors.${zoneKey}`, "Энэ хэсэгт уг өнгө байхгүй");
  }

  if (doc.elements.length > config.limits.maxElements)
    push("elements", `Хамгийн ихдээ ${config.limits.maxElements} давхарга нэмнэ`);

  const ids = new Set<string>();
  const regions = new Map(config.regions.map((r) => [r.id, r]));
  const regionCounts = new Map<string, number>();
  const logos = new Map(config.logos.map((l) => [l.id, l]));
  const fontIds = new Set(config.fonts.map((f) => f.id));
  const colorIds = new Set(config.colors.map((c) => c.id));

  doc.elements.forEach((el, i) => {
    const p = `elements.${i}`;
    if (ids.has(el.id)) push(`${p}.id`, "Давхаргын давхардсан дугаар");
    ids.add(el.id);

    const region = regions.get(el.regionId);
    if (!region) {
      push(`${p}.regionId`, "Тодорхойгүй байрлуулах хэсэг");
    } else {
      if (region.meshName !== el.meshName)
        push(`${p}.meshName`, "Давхарга өөрийн хэсэг дээрээ биш байна");
      if (!region.allowedTypes.includes(el.type))
        push(
          `${p}.type`,
          `«${region.label}» хэсэгт ${el.type === "logo" ? "лого" : "бичээс"} байрлуулах боломжгүй`,
        );
      if (!isUvInRegion(el.uv, region))
        push(`${p}.uv`, `Давхарга «${region.label}» хэсгээс гадуур байна`);
      const count = (regionCounts.get(region.id) ?? 0) + 1;
      regionCounts.set(region.id, count);
      if (count > region.maxElements)
        push(
          `${p}.regionId`,
          `«${region.label}» хэсэгт хамгийн ихдээ ${region.maxElements} давхарга байна`,
        );
    }

    if (el.type === "logo") {
      if (!config.tools.logos) push(p, "Энэ бараанд лого нэмэх боломжгүй");
      const logo = logos.get(el.logoId);
      if (!logo) push(`${p}.logoId`, "Энэ лого уг бараанд байхгүй");
      else if (
        el.tintColorId !== null &&
        (!logo.tintable || !logo.colorIds.includes(el.tintColorId))
      )
        push(`${p}.tintColorId`, "Энэ логонд уг өнгийг хэрэглэх боломжгүй");
      if (!inRange(el.widthCm, config.limits.logoWidthCm))
        push(`${p}.widthCm`, "Логоны хэмжээ зөвшөөрөгдсөн хязгаараас гадуур байна");
    } else {
      if (!config.tools.text) push(p, "Энэ бараанд бичээс нэмэх боломжгүй");
      if (!fontIds.has(el.fontId)) push(`${p}.fontId`, "Энэ фонт уг бараанд байхгүй");
      if (!colorIds.has(el.colorId)) push(`${p}.colorId`, "Энэ өнгө уг бараанд байхгүй");
      if (!el.text.trim()) push(`${p}.text`, "Бичээс хоосон байж болохгүй");
      if (el.text.length > config.limits.maxTextLength)
        push(`${p}.text`, `Бичээс ${config.limits.maxTextLength} хүртэл тэмдэгттэй байна`);
      if (el.text.split("\n").length > config.limits.maxTextLines)
        push(`${p}.text`, `Бичээс ${config.limits.maxTextLines} хүртэл мөртэй байна`);
      if (!inRange(el.sizeCm, config.limits.textSizeCm))
        push(`${p}.sizeCm`, "Бичээсний хэмжээ зөвшөөрөгдсөн хязгаараас гадуур байна");
    }
  });

  return issues;
}

export function isUvInRegion(
  uv: readonly [number, number],
  region: Pick<ConfiguredRegion, "uvMin" | "uvMax">,
): boolean {
  const eps = 1e-6;
  return (
    uv[0] >= region.uvMin[0] - eps &&
    uv[0] <= region.uvMax[0] + eps &&
    uv[1] >= region.uvMin[1] - eps &&
    uv[1] <= region.uvMax[1] + eps
  );
}

/** Creates an empty design for a configuration, with every zone set to its default colour. */
export function createEmptyDesign(config: ProductConfiguration, now = new Date()): DesignDocument {
  const zoneColors: Record<string, string> = {};
  for (const zone of config.zones) {
    const colorId = zone.defaultColorId ?? zone.colorIds[0];
    if (colorId) zoneColors[zone.key] = colorId;
  }
  const iso = now.toISOString();
  return {
    schemaVersion: DESIGN_SCHEMA_VERSION,
    productId: config.productId,
    configVersion: config.version,
    zoneColors,
    elements: [],
    createdAt: iso,
    updatedAt: iso,
  };
}
