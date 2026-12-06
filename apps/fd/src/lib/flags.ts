/**
 * Feature flags for UI that is built ahead of its API. Each defaults to ON in development (so
 * the design can be reviewed) and OFF in production until its backend ships. Override with
 * NEXT_PUBLIC_FEATURE_<NAME>=true|false. Backend needs per flag: docs/status.md.
 *
 * `process.env.NEXT_PUBLIC_*` must be referenced literally for Next to inline it.
 */
const defaultOn = process.env.NODE_ENV !== "production";
const read = (value: string | undefined) =>
  value === undefined || value === "" ? defaultOn : value === "true" || value === "1";

export const flags = {
  /** Heart buttons, saved items (local only until the wishlist API exists). */
  wishlist: read(process.env.NEXT_PUBLIC_FEATURE_WISHLIST),
  /** Shared-designs ring on Home, share actions. */
  sharedDesigns: read(process.env.NEXT_PUBLIC_FEATURE_SHARED_DESIGNS),
  /** "Загварын файлаа татах" (PNG/PDF/SVG export). */
  designExport: read(process.env.NEXT_PUBLIC_FEATURE_DESIGN_EXPORT),
  /** "Бидэнтэй холбогдох" custom product request. */
  customRequests: read(process.env.NEXT_PUBLIC_FEATURE_CUSTOM_REQUESTS),
} as const;

export type FeatureFlag = keyof typeof flags;
