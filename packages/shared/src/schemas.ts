import { z } from "zod";
import { DESIGN_SHARE_CHOICES, ELEMENT_TYPES, ORDER_STATUSES, PUBLISH_STATUSES } from "./enums";
import { DEFAULT_CURRENCY } from "./money";
import {
  anchorSchema,
  cameraPresetsSchema,
  customizationLimitsSchema,
  editorToolsSchema,
  hexColorSchema,
  MAX_ANCHORS_PER_REGION,
  vec2Schema,
} from "./configuration";
import { isUvInRegion } from "./design";

/* ----------------------------------------------------------------------------------------------
 * PATCH bodies
 * --------------------------------------------------------------------------------------------*/

type WithoutDefault<S> = S extends z.ZodDefault<infer Inner> ? Inner : S;

/**
 * The PATCH version of an input schema: every field optional and **without its default**. Zod 4
 * applies `.default()` even to keys omitted from a `.partial()` object, so a PATCH that changes
 * one field would silently overwrite others (unpublish a category, clear a sale price…).
 */
export function patchSchema<Shape extends z.ZodRawShape>(schema: z.ZodObject<Shape>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [
      key,
      ((field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType).optional(),
    ]),
  ) as unknown as { [K in keyof Shape]: z.ZodOptional<WithoutDefault<Shape[K]>> };
  return z.object(shape);
}

/* ----------------------------------------------------------------------------------------------
 * Auth
 * --------------------------------------------------------------------------------------------*/

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z
    .string()
    .min(10, "Use at least 10 characters")
    .max(128)
    .regex(/[A-Za-z]/, "Include a letter")
    .regex(/[0-9]/, "Include a number"),
  name: z.string().trim().min(1).max(80),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

/* ----------------------------------------------------------------------------------------------
 * Admin catalogue
 * --------------------------------------------------------------------------------------------*/

/** Mongolian Cyrillic → Latin, so names typed in Mongolian still produce a readable URL slug. */
const CYRILLIC_TO_LATIN: Readonly<Record<string, string>> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "j",
  з: "z",
  и: "i",
  й: "i",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  ө: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ү: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

/** URL slug from a display name: `Их сургуулийн Худи 2026` → `ikh-surguuliin-khudi-2026`. */
export function slugify(name: string): string {
  return [...name.toLowerCase().trim()]
    .map((ch) => CYRILLIC_TO_LATIN[ch] ?? ch)
    .join("")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
    .replace(/-$/, "");
}

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes");

const keySchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-zA-Z0-9_-]*$/, "Start with a lowercase letter; letters, numbers, - and _ only")
  .max(40);

export const publishStatusSchema = z.enum(PUBLISH_STATUSES);

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: slugSchema,
  description: z.string().trim().max(500).nullish(),
  sortOrder: z.number().int().default(0),
  status: publishStatusSchema.default("DRAFT"),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;

export const colorInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  hex: hexColorSchema,
  status: publishStatusSchema.default("PUBLISHED"),
});
export type ColorInput = z.infer<typeof colorInputSchema>;

/** Logo metadata (the file itself arrives via multipart upload). */
export const logoUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).nullish(),
  tintable: z.boolean().optional(),
  status: publishStatusSchema.optional(),
  colorIds: z.array(z.string()).max(50).optional(),
});
export type LogoUpdateInput = z.infer<typeof logoUpdateSchema>;

export const fontUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  family: z.string().trim().min(1).max(80).optional(),
  weight: z.number().int().min(100).max(900).optional(),
  style: z.enum(["normal", "italic"]).optional(),
  licenseNote: z.string().trim().max(500).nullish(),
  status: publishStatusSchema.optional(),
});
export type FontUpdateInput = z.infer<typeof fontUpdateSchema>;

export const modelUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  cameraPresets: cameraPresetsSchema.optional(),
  notes: z.string().trim().max(1000).nullish(),
});
export type ModelUpdateInput = z.infer<typeof modelUpdateSchema>;

/** Prices are integer minor units (e.g. cents). */
export const productInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: slugSchema,
  description: z.string().trim().max(5000).default(""),
  categoryId: z.string().min(1),
  basePrice: z.number().int().min(0).max(1_000_000_000),
  /** Price before a sale; must be higher than basePrice (checked by the server). null = no sale. */
  compareAtPrice: z.number().int().min(0).max(1_000_000_000).nullable().default(null),
  currency: z.string().length(3).toUpperCase().default(DEFAULT_CURRENCY),
  featured: z.boolean().default(false),
});
export type ProductInput = z.infer<typeof productInputSchema>;

/** Size runs offered as one-tap presets when creating a product. Any other size can be typed. */
export const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"] as const;

/** Variant SKU derived from the product slug and size, e.g. `ufe-hoodie` + `XL` → `UFE-HOODIE-XL`. */
export function makeVariantSku(slug: string, size: string): string {
  const s = size
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 8);
  const base = slug
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40 - s.length - 1);
  return `${base}-${s}`;
}

export const sizeStockSchema = z.object({
  size: z.string().trim().min(1).max(20),
  stock: z.number().int().min(0).max(1_000_000),
});
export type SizeStock = z.infer<typeof sizeStockSchema>;

/**
 * One-shot product creation: details, the size run with opening stock, and optionally a product
 * whose 3D customisation (model, zones, placement regions, logos, fonts, colours) is copied.
 */
export const productCreateSchema = productInputSchema.extend({
  sizes: z
    .array(sizeStockSchema)
    .max(30)
    .default([])
    .refine((s) => new Set(s.map((x) => x.size.toUpperCase())).size === s.length, {
      message: "Each size can be listed once",
    }),
  templateProductId: z.string().min(1).max(64).nullish(),
});
export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const productStatusSchema = z.object({ status: publishStatusSchema });

export const variantInputSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]+$/, "SKU may contain A–Z, 0–9 and dashes")
    .max(40)
    /** Omitted → generated from the product slug and size (`makeVariantSku`). */
    .optional(),
  size: z.string().trim().min(1).max(20),
  priceDelta: z.number().int().min(-100_000_000).max(100_000_000).default(0),
  stock: z.number().int().min(0).max(1_000_000),
  sortOrder: z.number().int().default(0),
  active: z.boolean().default(true),
});
export type VariantInput = z.infer<typeof variantInputSchema>;

export const zoneInputSchema = z.object({
  key: keySchema,
  label: z.string().trim().min(1).max(60),
  meshNames: z.array(z.string().min(1)).min(1).max(20),
  defaultColorId: z.string().nullish(),
  colorIds: z.array(z.string()).max(100).default([]),
  sortOrder: z.number().int().default(0),
});
export type ZoneInput = z.infer<typeof zoneInputSchema>;

export const regionInputSchema = z
  .object({
    key: keySchema,
    label: z.string().trim().min(1).max(60),
    meshName: z.string().min(1),
    uvMin: vec2Schema,
    uvMax: vec2Schema,
    allowedTypes: z.array(z.enum(ELEMENT_TYPES)).min(1),
    maxElements: z.number().int().min(1).max(20).default(3),
    sortOrder: z.number().int().default(0),
    /** Named one-tap placement spots inside the region. */
    anchors: z.array(anchorSchema).max(MAX_ANCHORS_PER_REGION).default([]),
  })
  .refine(
    (r) =>
      r.uvMin.every((v) => v >= 0 && v <= 1) &&
      r.uvMax.every((v) => v >= 0 && v <= 1) &&
      r.uvMin[0] < r.uvMax[0] &&
      r.uvMin[1] < r.uvMax[1],
    { message: "UV bounds must be within 0..1 and min < max", path: ["uvMax"] },
  )
  .refine((r) => new Set(r.anchors.map((a) => a.key)).size === r.anchors.length, {
    message: "Spot keys must be unique",
    path: ["anchors"],
  })
  .refine((r) => r.anchors.every((a) => isUvInRegion(a.uv, r)), {
    message: "Every spot must lie inside the region",
    path: ["anchors"],
  });
export type RegionInput = z.infer<typeof regionInputSchema>;

/** Draft customization settings for one product. Publishing snapshots these. */
export const customizationInputSchema = z.object({
  modelId: z.string().nullable(),
  tools: editorToolsSchema,
  limits: customizationLimitsSchema,
  logoIds: z.array(z.string()).max(200),
  fontIds: z.array(z.string()).max(50),
  colorIds: z.array(z.string()).max(200),
});
export type CustomizationInput = z.infer<typeof customizationInputSchema>;

/* ----------------------------------------------------------------------------------------------
 * Storefront queries
 * --------------------------------------------------------------------------------------------*/

const commaList = z
  .string()
  .max(500)
  .optional()
  .transform((v) =>
    v
      ? v
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 30)
      : [],
  );

/** Shop facets are counted over the search + category scope, before the other filters. */
export const productFacetsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
});
export type ProductFacetsQuery = z.infer<typeof productFacetsQuerySchema>;

/** Products a visitor can keep in "Хадгалсан бараа"; one list page shows them all. */
export const MAX_SAVED_PRODUCTS = 60;

export const productListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  featured: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  sort: z.enum(["newest", "price-asc", "price-desc", "name"]).default("newest"),
  /** Only these products (comma-separated slugs), e.g. the visitor's saved list. */
  slugs: z
    .string()
    .max(4000)
    .optional()
    .transform((v) =>
      v
        ? v
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, MAX_SAVED_PRODUCTS)
        : [],
    ),
  /** Garment colour ids (comma-separated); a product matches when it offers any of them. */
  colors: commaList,
  /** Sizes (comma-separated); a product matches when any of them is in stock. */
  sizes: commaList,
  /** Price range in minor units, inclusive. */
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  onSale: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  inStock: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

/* ----------------------------------------------------------------------------------------------
 * Designs
 * --------------------------------------------------------------------------------------------*/

/** Largest gallery preview accepted with a save (a JPEG data URL). */
export const DESIGN_PREVIEW_MAX_CHARS = 400_000;

export const designSaveSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    // Validated with designDocumentSchema + validateDesignAgainstConfig on the server.
    document: z.unknown(),
    /** The save dialog's choice; without one, sharing stays as it is. */
    sharing: z.enum(DESIGN_SHARE_CHOICES).optional(),
    /** Front view for the gallery (JPEG data URL); required when sharing is PUBLIC. */
    preview: z
      .string()
      .max(DESIGN_PREVIEW_MAX_CHARS)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
      .optional(),
  })
  .refine((v) => v.sharing !== "PUBLIC" || !!v.preview, {
    path: ["preview"],
    message: "A preview image is required to share a design",
  });
export type DesignSaveInput = z.infer<typeof designSaveSchema>;

/* ----------------------------------------------------------------------------------------------
 * Staff sign-in
 * --------------------------------------------------------------------------------------------*/

export const adminLoginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(80),
  password: z.string().min(1).max(128),
});
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

/* ----------------------------------------------------------------------------------------------
 * Checkout (guest-friendly: no account required)
 * --------------------------------------------------------------------------------------------*/

/** One design across a full size run (or several designs) fits in one cart. */
export const MAX_CART_LINES = 40;
/** Group orders (a club, a department) buy dozens per size; stock still caps each line. */
export const MAX_LINE_QUANTITY = 200;

export const cartLineInputSchema = z.object({
  productId: z.string().min(1).max(64),
  variantId: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  /** A customised garment carries its design document; the server re-validates it. */
  design: z.unknown().optional(),
  designName: z.string().trim().max(80).optional(),
});
export type CartLineInput = z.infer<typeof cartLineInputSchema>;

export const quoteInputSchema = z.object({
  items: z.array(cartLineInputSchema).min(1, "Сагс хоосон байна").max(MAX_CART_LINES),
});
export type QuoteInput = z.infer<typeof quoteInputSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

/** Phone numbers are compared by digits only ("9900 0000" = "99000000"). */
export const phoneDigits = (phone: string) => phone.replace(/\D/g, "");

/**
 * There is no delivery: every order is collected from the campus shop, so checkout asks only
 * for who is buying and how to reach them.
 */
export const checkoutInputSchema = quoteInputSchema.extend({
  /** Client-generated; resubmitting the same key returns the original order. */
  idempotencyKey: z.string().trim().min(16).max(64),
  customer: z.object({
    name: z.string().trim().min(1, "Нэрээ оруулна уу").max(80),
    email: z.string().trim().toLowerCase().email("Имэйл хаягаа зөв оруулна уу"),
    /** Required: the shop calls when the order is ready, and guests track orders by phone. */
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[+\d\s().-]*$/, "Утасны дугаараа зөв оруулна уу")
      .refine((v) => phoneDigits(v).length >= 6, "Утасны дугаараа оруулна уу"),
    /** Faculty, office or department buying for a group (алба / хэлтэс). */
    department: optionalText(120),
  }),
  note: optionalText(500),
});
export type CheckoutInput = z.infer<typeof checkoutInputSchema>;

/** Guest lookup proves ownership with the order's email or its phone number (one of them). */
export const orderLookupSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[+\d\s().-]+$/)
      .optional(),
  })
  .refine((v) => !!v.email !== !!v.phone, { message: "Provide an email or a phone number" });
export type OrderLookup = z.infer<typeof orderLookupSchema>;

/**
 * Shop-wide details buyers need after ordering: where to transfer the payment (with the order
 * number as the reference) and where/when to collect. Edited by staff in Admin › Settings.
 */
export const storeSettingsInputSchema = z.object({
  bankName: z.string().trim().max(80),
  bankAccountName: z.string().trim().max(120),
  bankAccountNumber: z
    .string()
    .trim()
    .max(40)
    .regex(/^[\dA-Za-z\s-]*$/, "Digits, letters, spaces and dashes only"),
  pickupLocation: z.string().trim().max(200),
  pickupHours: z.string().trim().max(120),
  contactPhone: z.string().trim().max(40),
  /** Extra payment instructions shown under the bank details (optional). */
  paymentNote: z.string().trim().max(500),
});
export type StoreSettingsInput = z.infer<typeof storeSettingsInputSchema>;

/** Sales report period: the last N days (Ulaanbaatar calendar days), or 0 for all time. */
export const REPORT_PERIODS = [7, 30, 90, 0] as const;
export const reportQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((d) => (REPORT_PERIODS as readonly number[]).includes(d), "Choose 7, 30, 90 or 0 days")
    .default(30),
});
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export const adminOrderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(ORDER_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
});
export type AdminOrderListQuery = z.infer<typeof adminOrderListQuerySchema>;

export const orderStatusChangeSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: optionalText(500),
});
export type OrderStatusChangeInput = z.infer<typeof orderStatusChangeSchema>;
