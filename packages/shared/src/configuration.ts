import { z } from "zod";
import { CAMERA_VIEWS, EDITOR_TOOLS, ELEMENT_TYPES } from "./enums";

/**
 * The *published configuration* of a customizable product.
 *
 * Produced by the backend when an admin publishes a product's customization setup. It is an
 * immutable snapshot (stored in ConfigurationRelease.snapshot) so that designs and orders can
 * always be re-rendered against the exact options that existed when they were created.
 *
 * The editor builds every option it offers from this object — nothing product-specific is
 * hardcoded in the frontend.
 */

export const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof vec3Schema>;

export const vec2Schema = z.tuple([z.number(), z.number()]);
export type Vec2 = z.infer<typeof vec2Schema>;

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Must be a 6-digit hex colour like #1A2B3C")
  .transform((v) => v.toUpperCase());

export const cameraPresetSchema = z.object({
  position: vec3Schema,
  target: vec3Schema,
});
export type CameraPreset = z.infer<typeof cameraPresetSchema>;

export const cameraPresetsSchema = z.object(
  Object.fromEntries(CAMERA_VIEWS.map((v) => [v, cameraPresetSchema])) as Record<
    (typeof CAMERA_VIEWS)[number],
    typeof cameraPresetSchema
  >,
);
export type CameraPresets = z.infer<typeof cameraPresetsSchema>;

export const editorToolsSchema = z.object(
  Object.fromEntries(EDITOR_TOOLS.map((t) => [t, z.boolean()])) as Record<
    (typeof EDITOR_TOOLS)[number],
    z.ZodBoolean
  >,
);
export type EditorTools = z.infer<typeof editorToolsSchema>;

export const rangeSchema = z
  .object({
    min: z.number().positive(),
    max: z.number().positive(),
    default: z.number().positive(),
  })
  .refine((r) => r.min <= r.default && r.default <= r.max, {
    message: "Range must satisfy min ≤ default ≤ max",
  });
export type Range = z.infer<typeof rangeSchema>;

export const customizationLimitsSchema = z.object({
  /** Maximum number of logo + text elements in one design. */
  maxElements: z.number().int().min(0).max(50),
  /** Maximum characters per text element. */
  maxTextLength: z.number().int().min(1).max(200),
  /** Maximum lines per text element. */
  maxTextLines: z.number().int().min(1).max(6),
  /** Printed logo width in centimetres. */
  logoWidthCm: rangeSchema,
  /** Font size (em height of one line) in centimetres. */
  textSizeCm: rangeSchema,
});
export type CustomizationLimits = z.infer<typeof customizationLimitsSchema>;

export const DEFAULT_LIMITS: CustomizationLimits = {
  maxElements: 8,
  maxTextLength: 40,
  maxTextLines: 3,
  logoWidthCm: { min: 4, max: 30, default: 12 },
  textSizeCm: { min: 1, max: 10, default: 3 },
};

export const DEFAULT_TOOLS: EditorTools = { colors: true, logos: true, text: true };

export interface ConfiguredZone {
  key: string;
  label: string;
  meshNames: string[];
  defaultColorId: string | null;
  colorIds: string[];
}

export interface ConfiguredLogo {
  id: string;
  name: string;
  description: string | null;
  url: string;
  /** width / height of the artwork. */
  aspectRatio: number;
  /** When true the artwork is monochrome and may be tinted with one of `colorIds`. */
  tintable: boolean;
  colorIds: string[];
}

export interface ConfiguredFont {
  id: string;
  family: string;
  displayName: string;
  weight: number;
  style: "normal" | "italic";
  url: string;
}

export interface ConfiguredColor {
  id: string;
  name: string;
  hex: string;
}

/**
 * A named one-tap placement spot inside a region ("Left chest", "Centre back"). Admin-defined;
 * the editor resolves `uv` to a surface point on the region's mesh. Purely a placement aid: the
 * resulting element is validated like any other (region bounds, capacity).
 */
export const anchorSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-zA-Z0-9_-]*$/, "Start with a lowercase letter; letters, numbers, - and _ only")
    .max(40),
  label: z.string().trim().min(1).max(40),
  uv: vec2Schema.refine((uv) => uv.every((v) => v >= 0 && v <= 1), "UV must be within 0..1"),
  /** Suggested logo width at this spot (cm); clamped to the product's logo limits. */
  widthCm: z.number().positive().max(100).nullish(),
});
export type ConfiguredAnchor = z.infer<typeof anchorSchema>;

export const MAX_ANCHORS_PER_REGION = 8;

export interface ConfiguredRegion {
  id: string;
  key: string;
  label: string;
  meshName: string;
  /** Allowed area in the target mesh's UV space (0..1). */
  uvMin: Vec2;
  uvMax: Vec2;
  allowedTypes: (typeof ELEMENT_TYPES)[number][];
  maxElements: number;
  /** Named placement spots; absent in snapshots published before 2026-12-04. */
  anchors?: ConfiguredAnchor[];
}

/**
 * The one-tap spots the editor offers for a region: its admin-defined anchors, or — when it has
 * none — the centre of the region labelled with the region's name.
 */
export function placementSpots(region: ConfiguredRegion): ConfiguredAnchor[] {
  if (region.anchors?.length) return region.anchors;
  return [
    {
      key: `${region.key}-centre`,
      label: region.label,
      uv: [(region.uvMin[0] + region.uvMax[0]) / 2, (region.uvMin[1] + region.uvMax[1]) / 2],
      widthCm: null,
    },
  ];
}

export interface ProductConfiguration {
  productId: string;
  productSlug: string;
  productName: string;
  version: number;
  publishedAt: string;
  model: {
    id: string;
    version: number;
    url: string;
    meshNames: string[];
    cameraPresets: CameraPresets;
  };
  zones: ConfiguredZone[];
  tools: EditorTools;
  logos: ConfiguredLogo[];
  fonts: ConfiguredFont[];
  colors: ConfiguredColor[];
  regions: ConfiguredRegion[];
  limits: CustomizationLimits;
}

export const DEFAULT_CAMERA_PRESETS: CameraPresets = {
  front: { position: [0, 0.45, 1.6], target: [0, 0.42, 0] },
  back: { position: [0, 0.45, -1.6], target: [0, 0.42, 0] },
  left: { position: [-1.6, 0.45, 0], target: [0, 0.42, 0] },
  right: { position: [1.6, 0.45, 0], target: [0, 0.42, 0] },
};
