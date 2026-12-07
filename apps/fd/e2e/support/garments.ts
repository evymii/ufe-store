import type { APIRequestContext } from "@playwright/test";
import type { StudioGarmentDto } from "@ums/shared";

const API = process.env.E2E_API_URL ?? "http://localhost:4100/api";

/**
 * The editor slug of an orderable garment with a 3D setup (a product, not a design-only model):
 * `E2E_PRODUCT_SLUG` when set, else the first one the studio lists. Null when the store has none.
 */
export async function orderableGarmentSlug(request: APIRequestContext): Promise<string | null> {
  if (process.env.E2E_PRODUCT_SLUG) return process.env.E2E_PRODUCT_SLUG;
  const res = await request.get(`${API}/studio/garments`);
  if (!res.ok()) return null;
  const { data } = (await res.json()) as { data: StudioGarmentDto[] };
  return data.find((g) => g.product)?.slug ?? null;
}
