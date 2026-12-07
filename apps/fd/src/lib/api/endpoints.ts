import type {
  AdminDesignReviewDto,
  DesignSaveInput,
  DesignSharing,
  PublicDesignDetailDto,
  PublicDesignDto,
  SessionDto,
  StudioGarmentDto,
  AdminHomeContentDto,
  AdminHomeSectionDto,
  HomeContentDto,
  HomeSectionInput,
  HomeSectionKey,
  SiteImageDto,
  AdminLoginInput,
  AdminOrderDto,
  AdminOrderSummaryDto,
  CartLineInput,
  CheckoutInput,
  OrderDto,
  OrderStatus,
  QuoteDto,
  SalesReportDto,
  StoreSettingsDto,
  StoreSettingsInput,
  AdminCustomizationDto,
  AdminProductDto,
  AuditLogDto,
  CategoryDto,
  StoreCategoryDto,
  CategoryInput,
  ColorDto,
  ColorInput,
  CustomizationInput,
  DashboardStatsDto,
  DesignDocument,
  DesignDto,
  DesignSummaryDto,
  FontDto,
  FontUpdateInput,
  LoginInput,
  LogoDto,
  LogoUpdateInput,
  ModelUpdateInput,
  ProductConfiguration,
  ProductCreateInput,
  ProductDetailDto,
  ProductInput,
  ProductModelDto,
  ProductReadinessDto,
  ProductFacetsDto,
  ProductSummaryDto,
  PublishCheck,
  PublishStatus,
  RegionDto,
  RegionInput,
  RegisterInput,
  UserDto,
  VariantDto,
  VariantInput,
  ZoneDto,
  ZoneInput,
} from "@ums/shared";
import { api, sessionToken } from "./client";

/** Typed API surface. Query keys live next to the calls that use them. */

/** Keeps the session token for later requests and hands the user to the caller. */
const startSession = ({ token, ...user }: SessionDto): UserDto => {
  sessionToken.set(token);
  return user;
};

export const authApi = {
  me: () => api.get<UserDto | null>("/auth/me"),
  login: (input: LoginInput) => api.post<SessionDto>("/auth/login", input).then(startSession),
  register: (input: RegisterInput) =>
    api.post<SessionDto>("/auth/register", input).then(startSession),
  adminLogin: (input: AdminLoginInput) =>
    api.post<SessionDto>("/auth/admin/login", input).then(startSession),
  logout: () => api.post<void>("/auth/logout").finally(sessionToken.clear),
};

/** Guest checkout — no account required. */
export const ordersApi = {
  quote: (items: CartLineInput[]) => api.post<QuoteDto>("/cart/quote", { items }),
  checkout: (input: CheckoutInput) => api.post<OrderDto>("/orders", input),
  /** Proof of ownership: the order's email or its phone number. */
  lookup: (number: string, proof: { email: string } | { phone: string }) =>
    api.get<OrderDto>(`/orders/${encodeURIComponent(number)}`, proof),
};

export interface ProductListParams {
  page?: number;
  pageSize?: number;
  q?: string;
  category?: string;
  featured?: boolean;
  sort?: "newest" | "price-asc" | "price-desc" | "name";
  /** Only these products (the saved list). */
  slugs?: string[];
  /** Garment colour ids; matches products offering any of them. */
  colors?: string[];
  /** Sizes; matches products with any of them in stock. */
  sizes?: string[];
  minPrice?: number;
  maxPrice?: number;
  onSale?: boolean;
  inStock?: boolean;
}

export const storeApi = {
  settings: () => api.get<StoreSettingsDto>("/store/settings"),
  /** Home section text and photos (Admin › Content), defaults included. */
  homeContent: () => api.get<HomeContentDto>("/content/home"),
  /** Everything the 3D studio can open: products with a 3D setup and models without one. */
  studioGarments: () => api.get<StudioGarmentDto[]>("/studio/garments"),
  categories: () => api.get<StoreCategoryDto[]>("/categories"),
  products: (params: ProductListParams = {}) =>
    api.page<ProductSummaryDto>("/products", {
      ...params,
      featured: params.featured === undefined ? undefined : String(params.featured),
      slugs: params.slugs?.join(","),
      colors: params.colors?.join(","),
      sizes: params.sizes?.join(","),
      onSale: params.onSale ? "true" : undefined,
      inStock: params.inStock ? "true" : undefined,
    }),
  facets: (scope: { q?: string; category?: string } = {}) =>
    api.get<ProductFacetsDto>("/products/facets", scope),
  product: (slug: string) => api.get<ProductDetailDto>(`/products/${encodeURIComponent(slug)}`),
  configuration: (idOrSlug: string, version?: number) =>
    api.get<ProductConfiguration>(`/products/${encodeURIComponent(idOrSlug)}/configuration`, {
      version,
    }),
};

export type DesignShareRequest = Pick<DesignSaveInput, "sharing" | "preview">;

/** Approved designs everyone can see. */
export const galleryApi = {
  designs: () => api.get<PublicDesignDto[]>("/gallery/designs"),
  design: (id: string) =>
    api.get<PublicDesignDetailDto>(`/gallery/designs/${encodeURIComponent(id)}`),
};

export const designsApi = {
  list: () => api.get<DesignSummaryDto[]>("/designs"),
  get: (id: string) => api.get<DesignDto>(`/designs/${id}`),
  /** `share`: an explicit save's choice (with the gallery preview when PUBLIC); omit to keep the current sharing. */
  create: (name: string, document: DesignDocument, share: DesignShareRequest = {}) =>
    api.post<DesignDto>("/designs", { name, document, ...share }),
  update: (id: string, name: string, document: DesignDocument, share: DesignShareRequest = {}) =>
    api.put<DesignDto>(`/designs/${id}`, { name, document, ...share }),
  remove: (id: string) => api.delete(`/designs/${id}`),
};

export type AdminCategory = CategoryDto & { productCount: number };
export type AdminColor = ColorDto & { usage: { products: number; zones: number; logos: number } };
export interface AdminCustomer {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  designCount: number;
  orderCount: number;
}

const form = (
  fields: Record<string, string | boolean | number | undefined | null>,
  file?: File,
) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields))
    if (v !== undefined && v !== null && v !== "") fd.append(k, String(v));
  if (file) fd.append("file", file);
  return fd;
};

export const adminApi = {
  dashboard: () => api.get<DashboardStatsDto>("/admin/dashboard"),
  /** Share requests (default: waiting for review). */
  designReviews: (sharing: DesignSharing = "PENDING") =>
    api.get<AdminDesignReviewDto[]>(`/admin/designs?sharing=${sharing}`),
  approveDesign: (id: string) => api.post(`/admin/designs/${encodeURIComponent(id)}/approve`),
  rejectDesign: (id: string) => api.post(`/admin/designs/${encodeURIComponent(id)}/reject`),
  homeContent: () => api.get<AdminHomeContentDto>("/admin/content/home"),
  updateHomeSection: <K extends HomeSectionKey>(key: K, input: HomeSectionInput<K>) =>
    api.put<AdminHomeSectionDto<K>>(`/admin/content/home/${key}`, input),
  resetHomeSection: (key: HomeSectionKey) => api.delete(`/admin/content/home/${key}`),
  uploadContentImage: (file: File) =>
    api.post<SiteImageDto>("/admin/content/images", form({}, file)),
  settings: () => api.get<StoreSettingsDto>("/admin/settings"),
  salesReport: (days: number) => api.get<SalesReportDto>("/admin/reports/sales", { days }),
  ordersCsv: (days: number) => api.file("/admin/orders/export.csv", { days }),
  updateSettings: (input: StoreSettingsInput) =>
    api.put<StoreSettingsDto>("/admin/settings", input),
  orders: (params: { page?: number; status?: OrderStatus; q?: string } = {}) =>
    api.page<AdminOrderSummaryDto>("/admin/orders", { pageSize: 25, ...params }),
  order: (id: string) => api.get<AdminOrderDto>(`/admin/orders/${id}`),
  setOrderStatus: (id: string, status: OrderStatus, note?: string) =>
    api.post<AdminOrderDto>(`/admin/orders/${id}/status`, { status, note }),
  auditLogs: (page = 1) => api.page<AuditLogDto>("/admin/audit-logs", { page, pageSize: 30 }),
  customers: (page = 1, q?: string) =>
    api.page<AdminCustomer>("/admin/customers", { page, pageSize: 30, q }),

  categories: () => api.get<AdminCategory[]>("/admin/categories"),
  createCategory: (input: CategoryInput) => api.post<CategoryDto>("/admin/categories", input),
  updateCategory: (id: string, input: Partial<CategoryInput>) =>
    api.patch<CategoryDto>(`/admin/categories/${id}`, input),
  deleteCategory: (id: string) => api.delete(`/admin/categories/${id}`),

  colors: () => api.get<AdminColor[]>("/admin/colors"),
  createColor: (input: ColorInput) => api.post<ColorDto>("/admin/colors", input),
  updateColor: (id: string, input: Partial<ColorInput>) =>
    api.patch<ColorDto>(`/admin/colors/${id}`, input),
  deleteColor: (id: string) => api.delete(`/admin/colors/${id}`),

  logos: () => api.get<LogoDto[]>("/admin/logos"),
  createLogo: (file: File, meta: { name: string; description?: string; tintable: boolean }) =>
    api.post<LogoDto>("/admin/logos", form(meta, file)),
  replaceLogoFile: (id: string, file: File) =>
    api.put<LogoDto>(`/admin/logos/${id}/file`, form({}, file)),
  updateLogo: (id: string, input: LogoUpdateInput) =>
    api.patch<LogoDto>(`/admin/logos/${id}`, input),
  deleteLogo: (id: string) => api.delete(`/admin/logos/${id}`),

  fonts: () => api.get<FontDto[]>("/admin/fonts"),
  createFont: (
    file: File,
    meta: {
      family: string;
      displayName: string;
      weight: number;
      style: string;
      licenseNote?: string;
    },
  ) => api.post<FontDto>("/admin/fonts", form(meta, file)),
  replaceFontFile: (id: string, file: File) =>
    api.put<FontDto>(`/admin/fonts/${id}/file`, form({}, file)),
  updateFont: (id: string, input: FontUpdateInput) =>
    api.patch<FontDto>(`/admin/fonts/${id}`, input),
  deleteFont: (id: string) => api.delete(`/admin/fonts/${id}`),

  models: () => api.get<ProductModelDto[]>("/admin/models"),
  model: (id: string) => api.get<ProductModelDto>(`/admin/models/${id}`),
  /** Large GLBs: progress (0–1) covers the upload; optimisation follows on the server. */
  createModel: (file: File, name: string, onProgress?: (fraction: number) => void) =>
    api.upload<ProductModelDto>("POST", "/admin/models", form({ name }, file), onProgress),
  replaceModelFile: (id: string, file: File, onProgress?: (fraction: number) => void) =>
    api.upload<ProductModelDto>("PUT", `/admin/models/${id}/file`, form({}, file), onProgress),
  /** The archived lossless master (admin only). */
  modelMaster: (id: string) => api.file(`/admin/models/${id}/master`),
  revalidateModel: (id: string) => api.post<ProductModelDto>(`/admin/models/${id}/validate`),
  updateModel: (id: string, input: ModelUpdateInput) =>
    api.patch<ProductModelDto>(`/admin/models/${id}`, input),
  deleteModel: (id: string) => api.delete(`/admin/models/${id}`),

  products: (params: { page?: number; q?: string; status?: PublishStatus } = {}) =>
    api.page<AdminProductDto>("/admin/products", { pageSize: 50, ...params }),
  product: (id: string) => api.get<AdminProductDto>(`/admin/products/${id}`),
  /** Details, size run and (optionally) a copy of another product's 3D setup, in one call. */
  createProduct: (input: ProductCreateInput) => api.post<AdminProductDto>("/admin/products", input),
  updateProduct: (id: string, input: Partial<ProductInput>) =>
    api.patch<AdminProductDto>(`/admin/products/${id}`, input),
  setProductStatus: (id: string, status: PublishStatus) =>
    api.patch<AdminProductDto>(`/admin/products/${id}/status`, { status }),
  deleteProduct: (id: string) => api.delete(`/admin/products/${id}`),
  productReadiness: (id: string) => api.get<ProductReadinessDto>(`/admin/products/${id}/readiness`),
  /** Releases pending 3D changes and publishes the product, atomically. Safe to retry. */
  goLive: (id: string) => api.post<ProductReadinessDto>(`/admin/products/${id}/go-live`),
  createVariant: (id: string, input: VariantInput) =>
    api.post<VariantDto>(`/admin/products/${id}/variants`, input),
  updateVariant: (id: string, variantId: string, input: Partial<VariantInput>) =>
    api.patch<VariantDto>(`/admin/products/${id}/variants/${variantId}`, input),
  deleteVariant: (id: string, variantId: string) =>
    api.delete(`/admin/products/${id}/variants/${variantId}`),
  addImage: (id: string, file: File, alt: string) =>
    api.post(`/admin/products/${id}/images`, form({ alt }, file)),
  deleteImage: (id: string, imageId: string) =>
    api.delete(`/admin/products/${id}/images/${imageId}`),

  customization: (productId: string) =>
    api.get<AdminCustomizationDto>(`/admin/customization/${productId}`),
  updateCustomization: (productId: string, input: CustomizationInput) =>
    api.put<AdminCustomizationDto>(`/admin/customization/${productId}`, input),
  checkCustomization: (productId: string) =>
    api.get<PublishCheck & { upToDate: boolean }>(`/admin/customization/${productId}/check`),
  publishCustomization: (productId: string) =>
    api.post<ProductConfiguration>(`/admin/customization/${productId}/publish`),
  createZone: (productId: string, input: ZoneInput) =>
    api.post<ZoneDto>(`/admin/products/${productId}/zones`, input),
  updateZone: (productId: string, zoneId: string, input: ZoneInput) =>
    api.put<ZoneDto>(`/admin/products/${productId}/zones/${zoneId}`, input),
  deleteZone: (productId: string, zoneId: string) =>
    api.delete(`/admin/products/${productId}/zones/${zoneId}`),
  createRegion: (productId: string, input: RegionInput) =>
    api.post<RegionDto>(`/admin/products/${productId}/regions`, input),
  updateRegion: (productId: string, regionId: string, input: RegionInput) =>
    api.put<RegionDto>(`/admin/products/${productId}/regions/${regionId}`, input),
  deleteRegion: (productId: string, regionId: string) =>
    api.delete(`/admin/products/${productId}/regions/${regionId}`),
};
