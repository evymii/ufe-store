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
  /** Хадгалсан бараа: products saved with the heart (kept in this browser). */
  saved: () => "/saved",
  /**
   * Opens the design studio: `design` reopens a saved design, `from` starts a new one from a
   * gallery design, `color` pre-selects a garment colour for a fresh one.
   */
  editor: (slug: string, opts: { color?: string; design?: string; from?: string } = {}) => {
    const sp = new URLSearchParams();
    if (opts.design) sp.set("design", opts.design);
    if (opts.from) sp.set("from", opts.from);
    if (opts.color) sp.set("color", opts.color);
    const qs = sp.toString();
    return `/editor/${encodeURIComponent(slug)}${qs ? `?${qs}` : ""}`;
  },
  /** The design studio: every 3D garment in a grid; a card opens the editor (nav "Загвар бүтээх"). */
  studio: () => "/studio",
  /** Загварын галерей: designs customers shared and staff approved. */
  gallery: () => "/designs",
  trackOrder: () => "/#track-order",
  cart: () => "/cart",
  checkout: () => "/checkout",
  order: (number: string) => `/orders/${encodeURIComponent(number.trim().toUpperCase())}`,
  account: () => "/account",
  signIn: (next?: string) => (next ? `/login?next=${encodeURIComponent(next)}` : "/login"),
  register: () => "/register",
  admin: () => "/admin",
  adminLogin: (next?: string) =>
    next ? `/admin/login?next=${encodeURIComponent(next)}` : "/admin/login",
  adminProducts: () => "/admin/products",
  adminNewProduct: () => "/admin/products/new",
  adminProduct: (id: string) => `/admin/products/${encodeURIComponent(id)}`,
  adminProductCustomize: (id: string) => `/admin/products/${encodeURIComponent(id)}/customize`,
  adminModels: () => "/admin/models",
  adminSettings: () => "/admin/settings",
  /** Admin › Content: every Home section, or the editor for one. */
  adminContent: (section?: string) =>
    section ? `/admin/content/${encodeURIComponent(section)}` : "/admin/content",
  adminReports: () => "/admin/reports",
  /** Admin › Designs: share requests to approve. */
  adminDesigns: () => "/admin/designs",
} as const;
