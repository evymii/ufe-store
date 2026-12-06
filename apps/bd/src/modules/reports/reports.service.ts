import type { OrderStatus, Prisma } from "@prisma/client";
import {
  DEFAULT_CURRENCY,
  ORDER_STATUSES,
  type DesignDocument,
  type ProductConfiguration,
  type SalesReportDto,
} from "@ums/shared";
import { prisma } from "../../config/prisma";

/** The shop's calendar: days start at midnight in Ulaanbaatar. */
export const STORE_TIME_ZONE = "Asia/Ulaanbaatar";
const DAY_MS = 86_400_000;
const MAX_CHART_DAYS = 120;

const DEAD: OrderStatus[] = ["CANCELLED", "REFUNDED"];
const PAID: OrderStatus[] = ["PAID", "IN_REVIEW", "IN_PRODUCTION", "READY_FOR_PICKUP", "PICKED_UP"];

const dayKey = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: STORE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

const reportInclude = {
  items: {
    select: {
      quantity: true,
      lineTotal: true,
      productSnapshot: true,
      designSnapshot: true,
      configSnapshot: true,
    },
  },
} satisfies Prisma.OrderInclude;
type ReportOrder = Prisma.OrderGetPayload<{ include: typeof reportInclude }>;

/** Orders in the period (all time for 0), oldest first. */
export async function ordersInPeriod(days: number, now = new Date()) {
  const from = days ? new Date(now.getTime() - (days - 1) * DAY_MS) : null;
  // Start of that Ulaanbaatar day (UTC+8, no DST).
  const start = from ? new Date(`${dayKey(from)}T00:00:00+08:00`) : null;
  const rows = await prisma.order.findMany({
    where: start ? { createdAt: { gte: start } } : {},
    orderBy: { createdAt: "asc" },
    include: reportInclude,
  });
  return { rows, start };
}

/** Garment (first zone) colour of a design line, or "Plain" for undecorated items. */
function garmentColour(item: ReportOrder["items"][number]) {
  const design = item.designSnapshot as unknown as DesignDocument | null;
  const config = item.configSnapshot as unknown as ProductConfiguration | null;
  if (!design || !config) return { name: "Plain (no design)", hex: null };
  const zone = config.zones[0];
  const color = config.colors.find((c) => c.id === (zone ? design.zoneColors[zone.key] : ""));
  return color ? { name: color.name, hex: color.hex } : { name: "Unknown", hex: null };
}

const tally = <K extends string>(rows: Map<K, number>, key: K, n: number) =>
  rows.set(key, (rows.get(key) ?? 0) + n);
const sortDesc = <T>(list: T[], by: (x: T) => number) => list.sort((a, b) => by(b) - by(a));

export async function salesReport(days: number, now = new Date()): Promise<SalesReportDto> {
  const { rows, start } = await ordersInPeriod(days, now);
  const live = rows.filter((o) => !DEAD.includes(o.status));
  const booked = live.reduce((s, o) => s + o.total, 0);
  const paid = rows.filter((o) => PAID.includes(o.status)).reduce((s, o) => s + o.total, 0);
  const pieces = live.flatMap((o) => o.items).reduce((s, i) => s + i.quantity, 0);
  const customizedPieces = live
    .flatMap((o) => o.items)
    .filter((i) => i.designSnapshot !== null)
    .reduce((s, i) => s + i.quantity, 0);

  // Daily series: every day of the period (capped), zero-filled.
  const chartDays = Math.min(
    MAX_CHART_DAYS,
    days ||
      Math.max(
        7,
        Math.ceil((now.getTime() - (rows[0]?.createdAt.getTime() ?? now.getTime())) / DAY_MS) + 1,
      ),
  );
  const byDay = new Map<string, { booked: number; orders: number }>();
  for (let i = chartDays - 1; i >= 0; i--)
    byDay.set(dayKey(new Date(now.getTime() - i * DAY_MS)), { booked: 0, orders: 0 });
  for (const o of live) {
    const d = byDay.get(dayKey(o.createdAt));
    if (d) {
      d.booked += o.total;
      d.orders += 1;
    }
  }

  const product = new Map<string, { booked: number; pieces: number }>();
  const size = new Map<string, number>();
  const color = new Map<string, { hex: string | null; pieces: number }>();
  for (const o of live)
    for (const i of o.items) {
      const snap = i.productSnapshot as { name?: string; size?: string };
      const p = product.get(snap.name ?? "?") ?? { booked: 0, pieces: 0 };
      p.booked += i.lineTotal;
      p.pieces += i.quantity;
      product.set(snap.name ?? "?", p);
      tally(size, snap.size ?? "?", i.quantity);
      const c = garmentColour(i);
      const cur = color.get(c.name) ?? { hex: c.hex, pieces: 0 };
      cur.pieces += i.quantity;
      color.set(c.name, cur);
    }

  const status = new Map<OrderStatus, number>();
  for (const o of rows) tally(status, o.status, 1);
  const department = new Map<string, { booked: number; orders: number }>();
  for (const o of live) {
    const key = o.department?.trim() || "—";
    const d = department.get(key) ?? { booked: 0, orders: 0 };
    d.booked += o.total;
    d.orders += 1;
    department.set(key, d);
  }

  return {
    days,
    from: start?.toISOString() ?? null,
    currency: rows[0]?.currency ?? DEFAULT_CURRENCY,
    kpis: {
      booked,
      paid,
      orders: live.length,
      averageOrder: live.length ? Math.round(booked / live.length) : 0,
      pieces,
      customizedPieces,
      customers: new Set(live.map((o) => o.email.toLowerCase())).size,
      cancelled: rows.length - live.length,
    },
    byDay: [...byDay].map(([date, v]) => ({ date, ...v })),
    byProduct: sortDesc(
      [...product].map(([name, v]) => ({ name, ...v })),
      (x) => x.booked,
    ),
    bySize: sortDesc(
      [...size].map(([s, pieces]) => ({ size: s, pieces })),
      (x) => x.pieces,
    ),
    byColor: sortDesc(
      [...color].map(([name, v]) => ({ name, ...v })),
      (x) => x.pieces,
    ),
    byStatus: ORDER_STATUSES.filter((s) => status.has(s)).map((s) => ({
      status: s,
      orders: status.get(s)!,
    })),
    byDepartment: sortDesc(
      [...department].map(([d, v]) => ({ department: d, ...v })),
      (x) => x.booked,
    ).slice(0, 15),
  };
}

/** Lets Excel detect UTF-8 (Cyrillic names) when the CSV is opened directly. */
const UTF8_BOM = String.fromCharCode(0xfeff);

const csvCell = (v: string | number | null | undefined) => {
  const s = String(v ?? "");
  // Quote everything; neutralise spreadsheet formulas from free-text fields.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** Orders of the period as CSV (UTF-8 with BOM so Excel shows Cyrillic correctly). */
export async function ordersCsv(days: number, now = new Date()) {
  const { rows } = await ordersInPeriod(days, now);
  const header = [
    "Order",
    "Placed",
    "Status",
    "Customer",
    "Phone",
    "Email",
    "Department",
    "Items",
    "Pieces",
    "Customised pieces",
    "Total (MNT)",
  ];
  const lines = rows
    .slice()
    .reverse()
    .map((o) => {
      const items = o.items
        .map((i) => {
          const snap = i.productSnapshot as { name?: string; size?: string };
          return `${snap.name} ${snap.size} ×${i.quantity}${i.designSnapshot ? " (custom)" : ""}`;
        })
        .join("; ");
      return [
        o.number,
        `${dayKey(o.createdAt)} ${new Intl.DateTimeFormat("en-GB", { timeZone: STORE_TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(o.createdAt)}`,
        o.status,
        o.customerName,
        o.phone,
        o.email,
        o.department,
        items,
        o.items.reduce((s, i) => s + i.quantity, 0),
        o.items.filter((i) => i.designSnapshot).reduce((s, i) => s + i.quantity, 0),
        o.total / 100,
      ]
        .map(csvCell)
        .join(",");
    });
  return `${UTF8_BOM}${[header.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}
