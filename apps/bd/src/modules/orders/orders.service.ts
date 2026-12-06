import { randomInt } from "node:crypto";
import type { Request } from "express";
import { Prisma } from "@prisma/client";
import {
  DEFAULT_CURRENCY,
  designDocumentSchema,
  phoneDigits,
  ORDER_TRANSITIONS,
  RESTOCKABLE_ORDER_STATUSES,
  validateDesignAgainstConfig,
  type AdminOrderDto,
  type AdminOrderListQuery,
  type AdminOrderSummaryDto,
  type CartLineInput,
  type OrderLookup,
  type CheckoutInput,
  type DesignDocument,
  type OrderDesignSummary,
  type OrderDto,
  type OrderItemDto,
  type OrderStatus,
  type OrderStatusChangeInput,
  type ProductConfiguration,
  type QuoteDto,
  type QuoteLineDto,
} from "@ums/shared";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { audit } from "../audit/audit.service";
import { assetUrl } from "../assets/asset.service";

type Db = Prisma.TransactionClient | typeof prisma;

/* ----------------------------------------------------------------------------------------------
 * Pricing — the server is the only source of truth for prices, stock and design validity.
 * --------------------------------------------------------------------------------------------*/

interface PricedLine extends QuoteLineDto {
  currency: string;
  design: DesignDocument | null;
  designName: string | null;
  configSnapshot: ProductConfiguration | null;
}

const lineProductInclude = {
  images: { include: { asset: true }, orderBy: { sortOrder: "asc" }, take: 1 },
  category: { select: { deletedAt: true, status: true } },
} satisfies Prisma.ProductInclude;

async function priceLines(db: Db, items: CartLineInput[]): Promise<PricedLine[]> {
  const productIds = [...new Set(items.map((i) => i.productId))];
  const variantIds = [...new Set(items.map((i) => i.variantId))];
  const [products, variants] = await Promise.all([
    db.product.findMany({ where: { id: { in: productIds } }, include: lineProductInclude }),
    db.productVariant.findMany({ where: { id: { in: variantIds } } }),
  ]);
  const productById = new Map(products.map((p) => [p.id, p]));
  const variantById = new Map(variants.map((v) => [v.id, v]));

  // Quantity already claimed by earlier lines of the same size (two designs on one size).
  const claimed = new Map<string, number>();
  const lines: PricedLine[] = [];

  for (const [index, item] of items.entries()) {
    const product = productById.get(item.productId);
    const variant = variantById.get(item.variantId);
    let problem: string | null = null;

    if (
      !product ||
      product.deletedAt ||
      product.status !== "PUBLISHED" ||
      product.category.deletedAt ||
      product.category.status !== "PUBLISHED"
    )
      problem = "Энэ бараа худалдаанаас гарсан байна";
    else if (!variant || variant.productId !== product.id || variant.deletedAt || !variant.active)
      problem = "Энэ хэмжээ худалдаанаас гарсан байна";

    const already = variant ? (claimed.get(variant.id) ?? 0) : 0;
    const available = variant && !problem ? Math.max(0, variant.stock - already) : 0;
    if (!problem && available < item.quantity)
      problem =
        available === 0
          ? "Энэ хэмжээ дууссан"
          : `Энэ хэмжээнээс ${available} ширхэг л үлдсэн байна`;
    if (variant) claimed.set(variant.id, already + item.quantity);

    let design: DesignDocument | null = null;
    let configSnapshot: ProductConfiguration | null = null;
    if (item.design !== undefined && item.design !== null && product) {
      const checked = await checkDesign(db, product.id, item.design);
      if ("problem" in checked) problem ??= checked.problem;
      else ({ design, config: configSnapshot } = checked);
    }

    const unitPrice = (product?.basePrice ?? 0) + (variant?.priceDelta ?? 0);
    const img = product?.images[0];
    lines.push({
      index,
      productId: item.productId,
      variantId: item.variantId,
      name: product?.name ?? "Unavailable product",
      slug: product?.slug ?? "",
      size: variant?.size ?? "",
      sku: variant?.sku ?? "",
      imageUrl: img ? assetUrl(img.asset) : null,
      quantity: item.quantity,
      unitPrice,
      lineTotal: unitPrice * item.quantity,
      customized: item.design !== undefined && item.design !== null,
      problem,
      available: Math.min(available, 99),
      currency: product?.currency ?? DEFAULT_CURRENCY,
      design,
      designName: item.designName?.trim() || null,
      configSnapshot,
    });
  }
  return lines;
}

async function checkDesign(
  db: Db,
  productId: string,
  raw: unknown,
): Promise<{ design: DesignDocument; config: ProductConfiguration } | { problem: string }> {
  const parsed = designDocumentSchema.safeParse(raw);
  if (!parsed.success) return { problem: "Хадгалсан загвар гэмтсэн байна — дахин бүтээнэ үү" };
  const doc = parsed.data;
  if (doc.productId !== productId) return { problem: "Загвар өөр бараанд хамаарна" };
  const release = await db.configurationRelease.findFirst({
    where: { productId, version: doc.configVersion },
  });
  if (!release)
    return {
      problem: "Энэ загвар барааны хуучин хувилбарт зориулагдсан — засварлагчид нээж шинэчилнэ үү",
    };
  const config = release.snapshot as unknown as ProductConfiguration;
  const issues = validateDesignAgainstConfig(doc, config);
  if (issues.length) return { problem: `Загварын алдаа: ${issues[0]!.message}` };
  return { design: doc, config };
}

function totals(lines: PricedLine[]) {
  const currencies = new Set(lines.map((l) => l.currency));
  if (currencies.size > 1)
    throw AppError.badRequest("Items in different currencies cannot be ordered together");
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  // Orders are collected from the campus shop: no delivery fee. No tax is charged yet.
  const tax = 0;
  return {
    currency: lines[0]?.currency ?? DEFAULT_CURRENCY,
    subtotal,
    tax,
    total: subtotal + tax,
  };
}

const publicLine = ({
  currency: _c,
  design: _d,
  designName: _n,
  configSnapshot: _s,
  ...line
}: PricedLine): QuoteLineDto => line;

export async function quote(items: CartLineInput[]): Promise<QuoteDto> {
  const lines = await priceLines(prisma, items);
  return {
    ...totals(lines),
    lines: lines.map(publicLine),
    ok: lines.every((l) => !l.problem),
  };
}

/* ----------------------------------------------------------------------------------------------
 * Checkout
 * --------------------------------------------------------------------------------------------*/

const orderInclude = {
  items: { orderBy: { id: "asc" } },
  statusHistory: {
    orderBy: { createdAt: "asc" },
    include: { changedBy: { select: { name: true, email: true } } },
  },
  payments: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

// No 0/O/1/I so numbers can be read out over the phone.
const NUMBER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newOrderNumber = () =>
  "UFE-" + Array.from({ length: 8 }, () => NUMBER_ALPHABET[randomInt(32)]).join("");

export async function checkout(req: Request, input: CheckoutInput): Promise<OrderDto> {
  const existing = await prisma.order.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: orderInclude,
  });
  if (existing) {
    // A retried submission (double click, flaky network) gets the original order back.
    if (existing.email !== input.customer.email)
      throw AppError.conflict("Энэ захиалга аль хэдийн илгээгдсэн");
    return toOrderDto(existing);
  }

  try {
    const order = await prisma.$transaction(
      async (tx) => {
        const lines = await priceLines(tx, input.items);
        const blocked = lines.filter((l) => l.problem);
        if (blocked.length)
          throw AppError.conflict(
            "Some items in your cart need attention",
            blocked.map((l) => ({ index: l.index, message: l.problem })),
          );
        const sums = totals(lines);

        // Atomic, oversell-proof stock decrement (row-level conditional update).
        const perVariant = new Map<string, number>();
        for (const l of lines)
          perVariant.set(l.variantId, (perVariant.get(l.variantId) ?? 0) + l.quantity);
        for (const [variantId, qty] of perVariant) {
          const { count } = await tx.productVariant.updateMany({
            where: { id: variantId, stock: { gte: qty } },
            data: { stock: { decrement: qty } },
          });
          if (!count) throw AppError.conflict("Нэг бараа дөнгөж сая дууслаа — сагсаа шалгана уу");
        }

        const created = await tx.order.create({
          data: {
            number: newOrderNumber(),
            userId: req.user?.id ?? null,
            customerName: input.customer.name,
            email: input.customer.email,
            phone: input.customer.phone ?? null,
            department: input.customer.department ?? null,
            customerNote: input.note ?? null,
            currency: sums.currency,
            subtotal: sums.subtotal,
            tax: sums.tax,
            total: sums.total,
            idempotencyKey: input.idempotencyKey,
            items: {
              create: lines.map((l) => ({
                productId: l.productId,
                variantId: l.variantId,
                quantity: l.quantity,
                unitPrice: l.unitPrice,
                lineTotal: l.lineTotal,
                productSnapshot: {
                  name: l.name,
                  slug: l.slug,
                  size: l.size,
                  sku: l.sku,
                  imageUrl: l.imageUrl,
                  designName: l.designName,
                },
                configSnapshot: (l.configSnapshot ?? undefined) as
                  Prisma.InputJsonValue | undefined,
                designSnapshot: (l.design ?? undefined) as Prisma.InputJsonValue | undefined,
              })),
            },
            statusHistory: { create: { toStatus: "PENDING_PAYMENT", note: "Order placed" } },
          },
          include: orderInclude,
        });
        await tx.inventoryReservation.createMany({
          data: [...perVariant].map(([variantId, quantity]) => ({
            variantId,
            orderId: created.id,
            quantity,
            status: "COMMITTED" as const,
            expiresAt: created.createdAt,
          })),
        });
        await audit(
          req,
          "order.create",
          "Order",
          created.id,
          {
            number: created.number,
            total: created.total,
          },
          tx,
        );
        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15_000 },
    );
    return toOrderDto(order);
  } catch (err) {
    // Concurrent duplicate submission: the other request won the idempotency key.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const row = await prisma.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: orderInclude,
      });
      if (row && row.email === input.customer.email) return toOrderDto(row);
    }
    throw err;
  }
}

/**
 * Guest order lookup: the order number alone is not enough, the email or the phone number given
 * at checkout must match too. Both mismatches answer 404 so numbers can't be probed.
 */
export async function lookup(number: string, proof: OrderLookup): Promise<OrderDto> {
  const row = await prisma.order.findFirst({
    where: { number: number.toUpperCase() },
    include: orderInclude,
  });
  const owns =
    !!row &&
    (proof.email
      ? row.email === proof.email
      : !!proof.phone &&
        !!row.phone &&
        phoneDigits(row.phone).length > 0 &&
        phoneDigits(row.phone) === phoneDigits(proof.phone));
  if (!owns) throw AppError.notFound("Order");
  return toOrderDto(row);
}

/* ----------------------------------------------------------------------------------------------
 * Admin
 * --------------------------------------------------------------------------------------------*/

export async function adminList(query: AdminOrderListQuery) {
  const q = query.q?.trim();
  const where: Prisma.OrderWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(q
      ? {
          OR: [
            { number: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { customerName: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: { items: { select: { quantity: true, designSnapshot: true } } },
    }),
    prisma.order.count({ where }),
  ]);
  const data: AdminOrderSummaryDto[] = rows.map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    customerName: o.customerName,
    email: o.email,
    department: o.department,
    itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
    customized: o.items.some((i) => i.designSnapshot !== null),
    total: o.total,
    currency: o.currency,
    createdAt: o.createdAt.toISOString(),
  }));
  return { data, page: query.page, pageSize: query.pageSize, total };
}

export async function adminGet(id: string): Promise<AdminOrderDto> {
  const row = await prisma.order.findUnique({ where: { id }, include: orderInclude });
  if (!row) throw AppError.notFound("Order");
  return toAdminDto(row);
}

export async function changeStatus(
  req: Request,
  id: string,
  input: OrderStatusChangeInput,
): Promise<AdminOrderDto> {
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw AppError.notFound("Order");
  const from = order.status;
  const to = input.status;
  if (!ORDER_TRANSITIONS[from].includes(to))
    throw AppError.badRequest(`An order that is ${label(from)} cannot be marked ${label(to)}`);

  await prisma.$transaction(async (tx) => {
    // Guard against two admins acting at once: only move from the status we validated.
    const { count } = await tx.order.updateMany({
      where: { id, status: from },
      data: { status: to },
    });
    if (!count) throw AppError.conflict("The order changed in the meantime — reload and retry");

    if ((to === "CANCELLED" || to === "REFUNDED") && RESTOCKABLE_ORDER_STATUSES.includes(from)) {
      const reservations = await tx.inventoryReservation.findMany({
        where: { orderId: id, status: "COMMITTED" },
      });
      for (const r of reservations)
        await tx.productVariant.update({
          where: { id: r.variantId },
          data: { stock: { increment: r.quantity } },
        });
      await tx.inventoryReservation.updateMany({
        where: { orderId: id, status: "COMMITTED" },
        data: { status: "RELEASED" },
      });
    }
    if (to === "PAID")
      await tx.payment.create({
        data: {
          orderId: id,
          provider: "manual",
          amount: order.total,
          currency: order.currency,
          status: "SUCCEEDED",
        },
      });
    if (to === "REFUNDED")
      await tx.payment.updateMany({
        where: { orderId: id, status: "SUCCEEDED" },
        data: { status: "REFUNDED" },
      });

    await tx.orderStatusHistory.create({
      data: {
        orderId: id,
        fromStatus: from,
        toStatus: to,
        note: input.note ?? null,
        changedById: req.user?.id ?? null,
      },
    });
    await audit(req, "order.status", "Order", id, { number: order.number, from, to }, tx);
  });
  return adminGet(id);
}

/* ----------------------------------------------------------------------------------------------
 * Serialisation
 * --------------------------------------------------------------------------------------------*/

const label = (s: OrderStatus) => s.toLowerCase().replace(/_/g, " ");

interface ProductSnapshot {
  name: string;
  slug: string;
  size: string;
  sku: string;
  imageUrl: string | null;
  designName?: string | null;
}

function summariseDesign(
  doc: DesignDocument,
  config: ProductConfiguration | null,
  name: string | null,
): OrderDesignSummary {
  const colors = new Map(config?.colors.map((c) => [c.id, c]) ?? []);
  const zones = new Map(config?.zones.map((z) => [z.key, z]) ?? []);
  const logos = new Map(config?.logos.map((l) => [l.id, l]) ?? []);
  const fonts = new Map(config?.fonts.map((f) => [f.id, f]) ?? []);
  const regions = new Map(config?.regions.map((r) => [r.id, r]) ?? []);
  const colorName = (id: string | null | undefined) =>
    id ? (colors.get(id)?.name ?? id) : "original";

  return {
    name,
    configVersion: doc.configVersion,
    zoneColors: Object.entries(doc.zoneColors).map(([key, colorId]) => ({
      zone: zones.get(key)?.label ?? key,
      color: colorName(colorId),
      hex: colors.get(colorId)?.hex ?? null,
    })),
    elements: doc.elements
      .filter((e) => !e.hidden)
      .map((e) => {
        const region = regions.get(e.regionId)?.label ?? e.regionId;
        const common = `rotation ${Math.round(e.rotation)}°, opacity ${Math.round(e.opacity * 100)}%`;
        if (e.type === "logo")
          return {
            type: "logo" as const,
            label: logos.get(e.logoId)?.name ?? e.logoId,
            region,
            details: `${e.widthCm.toFixed(1)} cm wide, colour ${colorName(e.tintColorId)}, ${common}`,
          };
        return {
          type: "text" as const,
          label: `“${e.text}”`,
          region,
          details: `${fonts.get(e.fontId)?.displayName ?? e.fontId}, ${e.sizeCm.toFixed(1)} cm, ${colorName(e.colorId)}, align ${e.align}, ${common}`,
        };
      }),
  };
}

function toItemDto(i: OrderRow["items"][number]): OrderItemDto {
  const snap = i.productSnapshot as unknown as ProductSnapshot;
  const design = i.designSnapshot as unknown as DesignDocument | null;
  return {
    id: i.id,
    productId: i.productId,
    variantId: i.variantId,
    name: snap.name,
    slug: snap.slug,
    size: snap.size,
    sku: snap.sku,
    imageUrl: snap.imageUrl,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    lineTotal: i.lineTotal,
    designDocument: design,
    design: design
      ? summariseDesign(
          design,
          i.configSnapshot as unknown as ProductConfiguration | null,
          snap.designName ?? null,
        )
      : null,
  };
}

function toOrderDto(o: OrderRow): OrderDto {
  return {
    number: o.number,
    status: o.status,
    currency: o.currency,
    subtotal: o.subtotal,
    tax: o.tax,
    total: o.total,
    customerName: o.customerName,
    email: o.email,
    phone: o.phone,
    department: o.department,
    note: o.customerNote,
    items: o.items.map(toItemDto),
    createdAt: o.createdAt.toISOString(),
  };
}

function toAdminDto(o: OrderRow): AdminOrderDto {
  return {
    ...toOrderDto(o),
    id: o.id,
    userId: o.userId,
    allowedTransitions: [...ORDER_TRANSITIONS[o.status]],
    statusHistory: o.statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      changedBy: h.changedBy ? h.changedBy.name || h.changedBy.email : null,
      createdAt: h.createdAt.toISOString(),
    })),
    payments: o.payments.map((p) => ({
      id: p.id,
      provider: p.provider,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      createdAt: p.createdAt.toISOString(),
    })),
    updatedAt: o.updatedAt.toISOString(),
  };
}

/** Exposed for the admin dashboard. */
export async function orderStats() {
  const [total, awaitingPayment, open, revenue] = await prisma.$transaction([
    prisma.order.count(),
    prisma.order.count({ where: { status: "PENDING_PAYMENT" } }),
    prisma.order.count({ where: { status: { in: ["PAID", "IN_REVIEW", "IN_PRODUCTION"] } } }),
    prisma.order.aggregate({
      _sum: { total: true },
      where: {
        status: { in: ["PAID", "IN_REVIEW", "IN_PRODUCTION", "READY_FOR_PICKUP", "PICKED_UP"] },
      },
    }),
  ]);
  return {
    total,
    awaitingPayment,
    open,
    revenue: revenue._sum?.total ?? 0,
    currency: DEFAULT_CURRENCY,
  };
}
