/**
 * Shared enums. String unions mirror the Prisma enums in apps/bd/prisma/schema.prisma —
 * keep them in sync (a backend test asserts this).
 */

export const ROLES = ["CUSTOMER", "ADMIN", "SUPER_ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const PUBLISH_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type PublishStatus = (typeof PUBLISH_STATUSES)[number];

export const MODEL_STATUSES = ["UPLOADED", "VALID", "INVALID", "ARCHIVED"] as const;
export type ModelStatus = (typeof MODEL_STATUSES)[number];

export const ASSET_KINDS = ["MODEL", "LOGO", "FONT", "IMAGE"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

/**
 * Who can see a saved design: PRIVATE (owner only), PENDING (owner asked to share; staff review),
 * PUBLIC (approved: in the gallery), REJECTED (staff declined).
 */
export const DESIGN_SHARING = ["PRIVATE", "PENDING", "PUBLIC", "REJECTED"] as const;
export type DesignSharing = (typeof DESIGN_SHARING)[number];
/** What the owner can ask for when saving. */
export const DESIGN_SHARE_CHOICES = ["PRIVATE", "PUBLIC"] as const;
export type DesignShareChoice = (typeof DESIGN_SHARE_CHOICES)[number];

export const ELEMENT_TYPES = ["logo", "text"] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const EDITOR_TOOLS = ["colors", "logos", "text"] as const;
export type EditorTool = (typeof EDITOR_TOOLS)[number];

export const TEXT_ALIGNS = ["left", "center", "right"] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "PAID",
  "IN_REVIEW",
  "IN_PRODUCTION",
  "READY_FOR_PICKUP",
  "PICKED_UP",
  "CANCELLED",
  "REFUNDED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const CAMERA_VIEWS = ["front", "back", "left", "right"] as const;
export type CameraView = (typeof CAMERA_VIEWS)[number];

/**
 * Allowed order status transitions (admin-driven; there is no online payment yet, so an admin
 * marks an order paid once payment is received). There is no delivery: finished orders wait at
 * the campus shop until the buyer collects them. Cancelled and refunded orders are final.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ["PAID", "CANCELLED"],
  PAID: ["IN_REVIEW", "IN_PRODUCTION", "CANCELLED", "REFUNDED"],
  IN_REVIEW: ["IN_PRODUCTION", "CANCELLED", "REFUNDED"],
  IN_PRODUCTION: ["READY_FOR_PICKUP", "REFUNDED"],
  READY_FOR_PICKUP: ["PICKED_UP", "REFUNDED"],
  PICKED_UP: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

/** Statuses in which the blank garments have not been used yet, so stock can be returned. */
export const RESTOCKABLE_ORDER_STATUSES: readonly OrderStatus[] = [
  "PENDING_PAYMENT",
  "PAID",
  "IN_REVIEW",
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Awaiting payment",
  PAID: "Paid",
  IN_REVIEW: "In review",
  IN_PRODUCTION: "In production",
  READY_FOR_PICKUP: "Ready for pickup",
  PICKED_UP: "Picked up",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};
