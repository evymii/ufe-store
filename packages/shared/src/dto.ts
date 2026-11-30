import type { ModelStatus, OrderStatus, PublishStatus, Role } from "./enums";
import type { CameraPresets, CustomizationLimits, EditorTools } from "./configuration";
import type { DesignDocument } from "./design";
import type { ShippingAddress } from "./schemas";

/** Response DTOs shared by backend serializers and frontend consumers. */

export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: Role;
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

export interface ProductModelDto {
  id: string;
  name: string;
  version: number;
  status: ModelStatus;
  asset: AssetDto;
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
}

/** Storefront product card / detail. */
export interface ProductSummaryDto {
  id: string;
  name: string;
  slug: string;
  basePrice: number;
  currency: string;
  featured: boolean;
  category: { id: string; name: string; slug: string };
  image: ProductImageDto | null;
  customizable: boolean;
  inStock: boolean;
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

export interface DesignDto {
  id: string;
  name: string;
  productId: string;
  product: { name: string; slug: string };
  version: number;
  configVersion: number;
  document: DesignDocument;
  createdAt: string;
  updatedAt: string;
}

export interface DesignSummaryDto {
  id: string;
  name: string;
  productId: string;
  product: { name: string; slug: string };
  version: number;
  updatedAt: string;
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
  shipping: number;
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
  name: string;
  slug: string;
  size: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  design: OrderDesignSummary | null;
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
  shipping: number;
  tax: number;
  total: number;
  customerName: string;
  email: string;
  phone: string | null;
  shippingAddress: ShippingAddress;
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
