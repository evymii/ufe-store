import type { DesignSharing, ModelStatus, OrderStatus, PublishStatus, Role } from "./enums";
import type {
  CameraPresets,
  ConfiguredAnchor,
  CustomizationLimits,
  EditorTools,
} from "./configuration";
import type { DesignDocument } from "./design";

/** Response DTOs shared by backend serializers and frontend consumers. */

export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/**
 * Sign-in / sign-up response: the user plus the session token. Browsers on another site than
 * the API (store on Vercel, API on Render) cannot rely on the session cookie, so the web app
 * sends this token as `Authorization: Bearer`; same-site setups keep using the cookie.
 */
export interface SessionDto extends UserDto {
  token: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  status: PublishStatus;
}

/** Public category with the number of published products in it (storefront collections). */
export interface StoreCategoryDto extends CategoryDto {
  productCount: number;
}

export interface ColorDto {
  id: string;
  name: string;
  hex: string;
  status: PublishStatus;
}

export interface AssetDto {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
}

export interface LogoDto {
  id: string;
  name: string;
  description: string | null;
  tintable: boolean;
  aspectRatio: number;
  status: PublishStatus;
  asset: AssetDto;
  colorIds: string[];
  productCount: number;
  updatedAt: string;
  /** Set on admin writes: which live products were re-published automatically. */
  autoPublish?: { published: string[]; skipped: { product: string; reason: string }[] };
}

export interface FontDto {
  id: string;
  family: string;
  displayName: string;
  weight: number;
  style: "normal" | "italic";
  licenseNote: string | null;
  status: PublishStatus;
  asset: AssetDto;
  updatedAt: string;
}

export interface ModelMeshReport {
  name: string;
  triangles: number;
  vertices: number;
  hasNormals: boolean;
  hasUVs: boolean;
  material: string | null;
}

export interface ModelValidationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  meshes: ModelMeshReport[];
  totalTriangles: number;
  boundingBox: { min: [number, number, number]; max: [number, number, number] } | null;
  materials: string[];
  textures: { name: string; mimeType: string; width: number | null; height: number | null }[];
  extensionsUsed: string[];
}

/**
 * What happened to an uploaded GLB: the upload is kept as a lossless master in the private
 * archive and a lighter web copy is what customers download.
 */
export interface ModelOptimizationReport {
  /** Size of the file the admin uploaded. */
  originalBytes: number;
  /** Lossless master (archived; pixel-identical images, unused data removed). */
  masterBytes: number;
  /** Web copy served to customers. */
  webBytes: number;
  /** Materials removed: alternative colourways (the editor recolours zones itself) and unused ones. */
  materialsRemoved: number;
  texturesBefore: number;
  texturesAfter: number;
  /** PNG images stored as lossless WebP in the master. */
  losslessImages: number;
  /** Web copy: WebP quality of colour, roughness and occlusion images (1–100). */
  webColourQuality: number;
  /** Web copy: how normal maps (stitching, seams) are encoded — the best level that fits. */
  webNormalMaps: "lossless" | "near-lossless" | `webp-${number}`;
  normalMapCount: number;
  /** Web copy: images scaled down to the editor's size limit (the master keeps them full size). */
  imagesDownscaled: number;
  /** Largest web copy the public storage accepts; the copy is encoded to fit (null: no limit). */
  webLimitBytes: number | null;
}

/** Largest uploaded GLB the API accepts, before optimisation. */
export const MAX_MODEL_UPLOAD_BYTES = 200 * 1024 * 1024;

export interface ProductModelDto {
  id: string;
  name: string;
  version: number;
  status: ModelStatus;
  /** The web copy customers download. */
  asset: AssetDto;
  /** Optimisation of the uploaded file; null for models uploaded before optimisation existed. */
  optimization: ModelOptimizationReport | null;
  /** A lossless master is archived and can be downloaded / compared. */
  hasMaster: boolean;
  meshNames: string[];
  validation: ModelValidationReport | null;
  cameraPresets: CameraPresets;
  notes: string | null;
  productCount: number;
  updatedAt: string;
}

export interface ProductImageDto {
  id: string;
  url: string;
  alt: string;
  sortOrder: number;
}

export interface VariantDto {
  id: string;
  sku: string;
  size: string;
  priceDelta: number;
  stock: number;
  sortOrder: number;
  active: boolean;
}

export interface ZoneDto {
  id: string;
  key: string;
  label: string;
  meshNames: string[];
  defaultColorId: string | null;
  colorIds: string[];
  sortOrder: number;
}

export interface RegionDto {
  id: string;
  key: string;
  label: string;
  meshName: string;
  uvMin: [number, number];
  uvMax: [number, number];
  allowedTypes: ("logo" | "text")[];
  maxElements: number;
  sortOrder: number;
  anchors: ConfiguredAnchor[];
}

/** Storefront product card / detail. */
export interface ProductSummaryDto {
  id: string;
  name: string;
  slug: string;
  basePrice: number;
  /** Pre-sale price when the product is on sale (higher than basePrice), else null. */
  compareAtPrice: number | null;
  currency: string;
  featured: boolean;
  category: { id: string; name: string; slug: string };
  image: ProductImageDto | null;
  customizable: boolean;
  inStock: boolean;
  /** Garment colours offered (first zone of the published configuration), in palette order. */
  colors: { id: string; name: string; hex: string }[];
  /** Active sizes, in size-run order. */
  sizes: string[];
}

/** Shop filter options with product counts (search + category scope). */
export interface ProductFacetsDto {
  colors: { id: string; name: string; hex: string; count: number }[];
  sizes: { size: string; count: number }[];
  price: { min: number; max: number } | null;
  onSale: number;
  inStock: number;
  total: number;
}

export interface ProductDetailDto extends ProductSummaryDto {
  description: string;
  images: ProductImageDto[];
  variants: (Omit<VariantDto, "stock"> & { available: boolean })[];
  configurationVersion: number | null;
  posterModelUrl: string | null;
}

/** Admin product view. */
export interface AdminProductDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  basePrice: number;
  compareAtPrice: number | null;
  currency: string;
  featured: boolean;
  status: PublishStatus;
  categoryId: string;
  category: { id: string; name: string };
  images: ProductImageDto[];
  variants: VariantDto[];
  publishedConfigVersion: number | null;
  hasUnpublishedChanges: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCustomizationDto {
  productId: string;
  modelId: string | null;
  model: ProductModelDto | null;
  tools: EditorTools;
  limits: CustomizationLimits;
  logoIds: string[];
  fontIds: string[];
  colorIds: string[];
  zones: ZoneDto[];
  regions: RegionDto[];
  draftUpdatedAt: string;
  releases: { version: number; publishedAt: string; publishedBy: string | null }[];
}

export interface PublishCheck {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** One line of a product's go-live checklist. `required` items block going live while not ok. */
export interface ReadinessItem {
  key: "price" | "sizes" | "photos" | "customization";
  ok: boolean;
  required: boolean;
  message: string;
}

/**
 * Whether a product can go live in one step (product published + customisation released).
 * Computed by the server; the admin renders it as a checklist next to the Publish button.
 */
export interface ProductReadinessDto {
  canGoLive: boolean;
  /** Product is PUBLISHED and the live customisation (if any) matches the draft. */
  live: boolean;
  status: PublishStatus;
  /** "none" = no 3D setup started (sold as a plain product); "draft" = changes not released. */
  customization: "none" | "draft" | "live";
  items: ReadinessItem[];
  /** Blocking problems of the 3D setup, verbatim from the publish check. */
  errors: string[];
  warnings: string[];
}

export interface DesignDto extends DesignSummaryDto {
  configVersion: number;
  document: DesignDocument;
  createdAt: string;
}

export interface DesignSummaryDto {
  id: string;
  name: string;
  productId: string;
  product: { name: string; slug: string };
  version: number;
  /** Who can see it; PENDING while staff review a share request. */
  sharing: DesignSharing;
  /** True while an approved version is in the public gallery (even during a new review). */
  inGallery: boolean;
  updatedAt: string;
}

/** A design in the public gallery: its approved version. */
export interface PublicDesignDto {
  id: string;
  name: string;
  product: { name: string; slug: string };
  previewUrl: string | null;
  /** Owner's first name only. */
  author: string | null;
  approvedAt: string;
}

/** An approved design opened as a starting point (its approved version's document). */
export interface PublicDesignDetailDto extends PublicDesignDto {
  productId: string;
  configVersion: number;
  document: DesignDocument;
}

/** A share request in Admin › Designs. */
export interface AdminDesignReviewDto {
  id: string;
  name: string;
  product: { name: string; slug: string };
  owner: { name: string | null; email: string };
  sharing: DesignSharing;
  /** The version under review (or the public one), its preview and the text it shows. */
  version: number;
  previewUrl: string | null;
  texts: string[];
  logos: string[];
  requestedAt: string;
  reviewedAt: string | null;
}

export interface AuditLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actor: { id: string; email: string } | null;
  metadata: unknown;
  createdAt: string;
}

export interface DashboardStatsDto {
  products: { total: number; published: number };
  logos: number;
  fonts: number;
  colors: number;
  models: { total: number; valid: number };
  customers: number;
  designs: number;
  orders: {
    total: number;
    awaitingPayment: number;
    open: number;
    revenue: number;
    currency: string;
  };
  recentAudit: AuditLogDto[];
}

/* ----------------------------------------------------------------------------------------------
 * Commerce
 * --------------------------------------------------------------------------------------------*/

export interface QuoteLineDto {
  index: number;
  productId: string;
  variantId: string;
  name: string;
  slug: string;
  size: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  customized: boolean;
  /** Present when the line cannot be ordered as-is (sold out, unpublished, invalid design…). */
  problem: string | null;
  /** Units currently available for this size (capped), for quantity pickers. */
  available: number;
}

export interface QuoteDto {
  currency: string;
  lines: QuoteLineDto[];
  subtotal: number;
  tax: number;
  total: number;
  ok: boolean;
}

/** Human-readable description of one design element, for order review and production. */
export interface OrderDesignElementSummary {
  type: "logo" | "text";
  label: string;
  region: string;
  details: string;
}

export interface OrderDesignSummary {
  name: string | null;
  configVersion: number;
  zoneColors: { zone: string; color: string; hex: string | null }[];
  elements: OrderDesignElementSummary[];
}

export interface OrderItemDto {
  id: string;
  productId: string;
  variantId: string;
  name: string;
  slug: string;
  size: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  design: OrderDesignSummary | null;
  /** The exact design as ordered (the buyer's own data): lets them reorder it. */
  designDocument: DesignDocument | null;
}

export interface OrderStatusHistoryDto {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  changedBy: string | null;
  createdAt: string;
}

export interface OrderPaymentDto {
  id: string;
  provider: string;
  amount: number;
  currency: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED";
  createdAt: string;
}

/** What the buyer sees (confirmation / lookup). */
export interface OrderDto {
  number: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  customerName: string;
  email: string;
  phone: string | null;
  /** Faculty / office / department the order is for, when the buyer gave one. */
  department: string | null;
  note: string | null;
  items: OrderItemDto[];
  createdAt: string;
}

export interface AdminOrderSummaryDto {
  id: string;
  number: string;
  status: OrderStatus;
  customerName: string;
  email: string;
  department: string | null;
  itemCount: number;
  customized: boolean;
  total: number;
  currency: string;
  createdAt: string;
}

export interface AdminOrderDto extends OrderDto {
  id: string;
  userId: string | null;
  allowedTransitions: OrderStatus[];
  statusHistory: OrderStatusHistoryDto[];
  payments: OrderPaymentDto[];
  updatedAt: string;
}

/** Public shop details (payment + pickup). Empty strings mean "not configured yet". */
export interface StoreSettingsDto {
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  pickupLocation: string;
  pickupHours: string;
  contactPhone: string;
  paymentNote: string;
  updatedAt: string | null;
}

/** Admin sales report for a period. Money in minor units; "booked" excludes cancelled/refunded. */
export interface SalesReportDto {
  days: number;
  from: string | null;
  currency: string;
  kpis: {
    /** Orders not cancelled or refunded (awaiting payment included). */
    booked: number;
    /** Orders paid or further along. */
    paid: number;
    orders: number;
    averageOrder: number;
    pieces: number;
    customizedPieces: number;
    customers: number;
    cancelled: number;
  };
  /** One entry per calendar day (Asia/Ulaanbaatar), oldest first; at most 120 days. */
  byDay: { date: string; booked: number; orders: number }[];
  byProduct: { name: string; booked: number; pieces: number }[];
  bySize: { size: string; pieces: number }[];
  byColor: { name: string; hex: string | null; pieces: number }[];
  byStatus: { status: OrderStatus; orders: number }[];
  byDepartment: { department: string; booked: number; orders: number }[];
}
