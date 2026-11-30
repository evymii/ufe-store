import { z } from "zod";
import { ELEMENT_TYPES, ORDER_STATUSES, PUBLISH_STATUSES } from "./enums";
import { DEFAULT_CURRENCY } from "./money";
import {
  cameraPresetsSchema,
  customizationLimitsSchema,
  editorToolsSchema,
  hexColorSchema,
  vec2Schema,
} from "./configuration";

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
  currency: z.string().length(3).toUpperCase().default(DEFAULT_CURRENCY),
  featured: z.boolean().default(false),
});
export type ProductInput = z.infer<typeof productInputSchema>;

export const productStatusSchema = z.object({ status: publishStatusSchema });

export const variantInputSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]+$/, "SKU may contain A–Z, 0–9 and dashes")
    .max(40),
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
  })
  .refine(
    (r) =>
      r.uvMin.every((v) => v >= 0 && v <= 1) &&
      r.uvMax.every((v) => v >= 0 && v <= 1) &&
      r.uvMin[0] < r.uvMax[0] &&
      r.uvMin[1] < r.uvMax[1],
    { message: "UV bounds must be within 0..1 and min < max", path: ["uvMax"] },
  );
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
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

/* ----------------------------------------------------------------------------------------------
 * Designs
 * --------------------------------------------------------------------------------------------*/

export const designSaveSchema = z.object({
  name: z.string().trim().min(1).max(80),
  // Validated with designDocumentSchema + validateDesignAgainstConfig on the server.
  document: z.unknown(),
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

export const MAX_CART_LINES = 20;
export const MAX_LINE_QUANTITY = 20;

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
  items: z.array(cartLineInputSchema).min(1, "Your cart is empty").max(MAX_CART_LINES),
});
export type QuoteInput = z.infer<typeof quoteInputSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

export const shippingAddressSchema = z.object({
  line1: z.string().trim().min(1, "Enter your street address").max(120),
  line2: optionalText(120),
  city: z.string().trim().min(1, "Enter your city").max(80),
  region: optionalText(80),
  postalCode: z.string().trim().min(1, "Enter your postal code").max(20),
  country: z.string().trim().min(2, "Enter your country").max(60),
});
export type ShippingAddress = z.infer<typeof shippingAddressSchema>;

export const checkoutInputSchema = quoteInputSchema.extend({
  /** Client-generated; resubmitting the same key returns the original order. */
  idempotencyKey: z.string().trim().min(16).max(64),
  customer: z.object({
    name: z.string().trim().min(1, "Enter your name").max(80),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[+\d\s().-]*$/, "Enter a valid phone number")
      .optional()
      .transform((v) => v || undefined),
  }),
  shippingAddress: shippingAddressSchema,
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

/** Phone numbers are compared by digits only ("9900 0000" = "99000000"). */
export const phoneDigits = (phone: string) => phone.replace(/\D/g, "");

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
