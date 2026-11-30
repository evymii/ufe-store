/**
 * Every storefront URL in one place. Pages link through these builders so a route can move
 * (or a new page can be wired in) by changing one line here.
 */
export const routes = {
  home: () => "/",
  shop: (params: { category?: string; q?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.category) sp.set("category", params.category);
    if (params.q) sp.set("q", params.q);
    const qs = sp.toString();
    return qs ? `/shop?${qs}` : "/shop";
  },
  product: (slug: string) => `/products/${encodeURIComponent(slug)}`,
  /** Opens the design studio; `color` pre-selects a garment colour for a fresh design. */
  editor: (slug: string, opts: { color?: string } = {}) =>
    `/editor/${encodeURIComponent(slug)}${opts.color ? `?color=${encodeURIComponent(opts.color)}` : ""}`,
  /** Home sections that act as destinations (nav "Загвар бүтээх", footer "Захиалга шалгах"). */
  studio: () => "/#studio",
  trackOrder: () => "/#track-order",
  cart: () => "/cart",
  checkout: () => "/checkout",
  order: (number: string) => `/orders/${encodeURIComponent(number.trim().toUpperCase())}`,
  account: () => "/account",
  signIn: () => "/login",
  register: () => "/register",
  admin: () => "/admin",
} as const;
