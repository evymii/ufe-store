/**
 * The 3D studio's garments. A garment is either a product with a published 3D setup (it can be
 * ordered) or a published 3D model that no product uses yet (it can be designed on and saved; it
 * becomes orderable once the store gives it a product with price and sizes).
 *
 * A model garment travels through the same channels as a product: its configuration's `productId`
 * is `model:<modelId>` and its slug (the editor URL) is `model-<modelId>`.
 */
export const MODEL_GARMENT_ID_PREFIX = "model:";
export const MODEL_GARMENT_SLUG_PREFIX = "model-";

export const modelGarmentId = (modelId: string) => `${MODEL_GARMENT_ID_PREFIX}${modelId}`;
export const modelGarmentSlug = (modelId: string) => `${MODEL_GARMENT_SLUG_PREFIX}${modelId}`;

/** The model id behind a garment id or slug, or null for a product. */
export function modelIdOfGarment(idOrSlug: string): string | null {
  for (const prefix of [MODEL_GARMENT_ID_PREFIX, MODEL_GARMENT_SLUG_PREFIX])
    if (idOrSlug.startsWith(prefix) && idOrSlug.length > prefix.length)
      return idOrSlug.slice(prefix.length);
  return null;
}

export const isModelGarment = (idOrSlug: string) => modelIdOfGarment(idOrSlug) !== null;

/**
 * The garment models the store publishes, one per apps/fd/public folder (`pnpm models:sync`).
 * Only these are kept as the studio's 3D models.
 */
export const PUBLIC_MODEL_SOURCES = ["hoodie", "longsleeve", "tshirt", "zipup"] as const;
export type PublicModelSource = (typeof PUBLIC_MODEL_SOURCES)[number];

export const isPublicModelSource = (value: unknown): value is PublicModelSource =>
  (PUBLIC_MODEL_SOURCES as readonly unknown[]).includes(value);

/** The garment the Home scroll story is told on. */
export const STORY_MODEL_SOURCE: PublicModelSource = "hoodie";

export interface StudioGarmentDto {
  /** Editor URL slug: the product slug, or `model-<modelId>`. */
  slug: string;
  name: string;
  /** The public folder its 3D model comes from, or null for an admin-uploaded model. */
  source: PublicModelSource | null;
  /** The product to order, or null while the model has none. */
  product: {
    id: string;
    slug: string;
    categorySlug: string;
    basePrice: number;
    currency: string;
    sizes: string[];
  } | null;
}
