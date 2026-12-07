"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Shirt, Sparkles } from "lucide-react";
import {
  formatMoney,
  ORDER_STATUS_LABELS,
  RESTOCKABLE_ORDER_STATUSES,
  type AdminOrderDto,
  type OrderStatus,
} from "@ums/shared";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { adminApi } from "@/lib/api/endpoints";
import { ErrorState, useAdminMutation } from "./common";
import { OrderStatusBadge } from "./orders-page";
import { groupOrderItems } from "@/features/cart/groups";
import { PrintFilesPanel } from "./print-files-panel";

const ACTION_LABELS: Partial<Record<OrderStatus, string>> = {
  PAID: "Mark as paid",
  IN_REVIEW: "Start review",
  IN_PRODUCTION: "Send to production",
  READY_FOR_PICKUP: "Ready for pickup",
  PICKED_UP: "Mark picked up",
  CANCELLED: "Cancel order",
  REFUNDED: "Mark refunded",
};
const DESTRUCTIVE: OrderStatus[] = ["CANCELLED", "REFUNDED"];

export function OrderDetailPage({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["admin", "order", id], queryFn: () => adminApi.order(id) });
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <p className="text-sm text-fg-secondary">Loading order…</p>;
  return <OrderDetail order={q.data} />;
}

function OrderDetail({ order }: { order: AdminOrderDto }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const m = (v: number) => formatMoney(v, order.currency);

  const change = useAdminMutation(
    (status: OrderStatus) => adminApi.setOrderStatus(order.id, status, note.trim() || undefined),
    {
      invalidate: [
        ["admin", "orders"],
        ["admin", "dashboard"],
      ],
      success: (o) => `Order ${o.number} is now ${ORDER_STATUS_LABELS[o.status].toLowerCase()}`,
      onSuccess: (o) => {
        qc.setQueryData(["admin", "order", order.id], o);
        setNote("");
      },
    },
  );

  const act = (to: OrderStatus) => {
    if (DESTRUCTIVE.includes(to)) {
      const restock = RESTOCKABLE_ORDER_STATUSES.includes(order.status);
      const msg = `${ACTION_LABELS[to]} ${order.number}? This cannot be undone.${
        restock ? " Stock for these items will be returned." : ""
      }`;
      if (!confirm(msg)) return;
    }
    change.mutate(to);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/admin/orders"
            className="mb-2 inline-flex items-center gap-1 text-xs text-fg-secondary hover:text-fg"
          >
            <ArrowLeft className="size-3.5" /> Orders
          </Link>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <span className="font-mono">{order.number}</span>
            <OrderStatusBadge status={order.status} />
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">
            Placed {new Date(order.createdAt).toLocaleString()} ·{" "}
            {order.userId ? "signed-in customer" : "guest checkout"}
          </p>
        </div>
        <p className="text-2xl font-semibold tabular-nums">{m(order.total)}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="rounded-lg border border-line bg-surface">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Items</h2>
            <ul className="divide-y">
              {groupOrderItems(order.items).map((g) => {
                const i = g.lines[0]!.line;
                const pieces = g.lines.reduce((n, { line }) => n + line.quantity, 0);
                const total = g.lines.reduce((n, { line }) => n + line.lineTotal, 0);
                return (
                  <li key={g.key} className="space-y-3 p-4">
                    <div className="flex gap-3">
                      <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-canvas">
                        {i.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={i.imageUrl} alt="" className="size-full object-cover" />
                        ) : (
                          <Shirt className="size-5 text-fg-tertiary" aria-hidden />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-medium">
                          {pieces} × {i.name}
                        </p>
                        <table className="mt-1 text-fg-secondary">
                          <tbody>
                            {g.lines.map(({ line }) => (
                              <tr key={line.id}>
                                <td className="pr-4">Size {line.size}</td>
                                <td className="pr-4 font-mono text-xs">{line.sku}</td>
                                <td className="pr-4 tabular-nums">× {line.quantity}</td>
                                <td className="tabular-nums">{m(line.lineTotal)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-sm tabular-nums">{m(total)}</p>
                    </div>
                    {i.design && (
                      <div className="rounded-lg border border-brand/20 bg-brand-tint/40 p-3 text-xs">
                        <p className="mb-2 flex items-center gap-1 font-medium text-fg-brand">
                          <Sparkles className="size-3.5" /> Custom design
                          {i.design.name ? ` “${i.design.name}”` : ""} · configuration v
                          {i.design.configVersion}
                          {g.lines.length > 1 && ` · one print job for ${pieces} pieces`}
                        </p>
                        {i.design.zoneColors.length > 0 && (
                          <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
                            {i.design.zoneColors.map((z) => (
                              <span key={z.zone} className="inline-flex items-center gap-1.5">
                                <span
                                  className="size-3 rounded-full ring-1 ring-fg/10"
                                  style={{ backgroundColor: z.hex ?? "transparent" }}
                                />
                                {z.zone}: {z.color}
                              </span>
                            ))}
                          </div>
                        )}
                        {i.design.elements.length ? (
                          <ul className="space-y-1">
                            {i.design.elements.map((e, n) => (
                              <li key={n}>
                                <span className="font-medium">
                                  {e.type === "logo" ? "Logo" : "Text"} {e.label}
                                </span>{" "}
                                on {e.region} —{" "}
                                <span className="text-fg-secondary">{e.details}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-fg-secondary">No logos or text — colours only.</p>
                        )}
                        {i.designDocument && (
                          <PrintFilesPanel
                            doc={i.designDocument}
                            productId={i.productId}
                            prefix={order.number}
                          />
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <dl className="space-y-1 border-t p-4 text-sm">
              <div className="flex justify-between text-fg-secondary">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{m(order.subtotal)}</dd>
              </div>
              {order.tax > 0 && (
                <div className="flex justify-between text-fg-secondary">
                  <dt>Tax</dt>
                  <dd className="tabular-nums">{m(order.tax)}</dd>
                </div>
              )}
              <div className="flex justify-between font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{m(order.total)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-lg border border-line bg-surface">
            <h2 className="border-b px-4 py-3 text-sm font-medium">History</h2>
            <ol className="space-y-3 p-4 text-sm">
              {order.statusHistory.map((h) => (
                <li key={h.id} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-fg-tertiary" />
                  <div>
                    <p>
                      <span className="font-medium">{ORDER_STATUS_LABELS[h.toStatus]}</span>
                      <span className="text-fg-secondary">
                        {" "}
                        · {new Date(h.createdAt).toLocaleString()}
                        {h.changedBy ? ` · ${h.changedBy}` : ""}
                      </span>
                    </p>
                    {h.note && <p className="text-fg-secondary">{h.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-6">
          <section className="space-y-3 rounded-lg border border-line bg-surface p-4">
            <h2 className="text-sm font-medium">Update status</h2>
            {order.allowedTransitions.length ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="status-note" className="text-xs text-fg-secondary">
                    Note (optional, saved to history)
                  </Label>
                  <Textarea
                    id="status-note"
                    rows={2}
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Paid by bank transfer, tracking number…"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  {order.allowedTransitions.map((to) => (
                    <Button
                      key={to}
                      variant={DESTRUCTIVE.includes(to) ? "outline" : "default"}
                      className={DESTRUCTIVE.includes(to) ? "text-danger" : undefined}
                      disabled={change.isPending}
                      onClick={() => act(to)}
                    >
                      {ACTION_LABELS[to] ?? ORDER_STATUS_LABELS[to]}
                    </Button>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-fg-secondary">This order is closed.</p>
            )}
          </section>

          <section className="space-y-1 rounded-lg border border-line bg-surface p-4 text-sm">
            <h2 className="mb-2 font-medium">Customer</h2>
            <p>{order.customerName}</p>
            <a
              href={`mailto:${order.email}`}
              className="block text-fg-secondary underline-offset-4 hover:underline"
            >
              {order.email}
            </a>
            {order.phone && (
              <a href={`tel:${order.phone}`} className="block text-fg-secondary">
                {order.phone}
              </a>
            )}
            {order.department && <p className="text-fg-secondary">{order.department}</p>}
            <p className="pt-1 text-xs text-fg-tertiary">Collects from the campus shop.</p>
          </section>

          {order.note && (
            <section className="rounded-lg border border-line bg-surface p-4 text-sm">
              <h2 className="mb-1 font-medium">Customer note</h2>
              <p className="whitespace-pre-line text-fg-secondary">{order.note}</p>
            </section>
          )}

          <section className="rounded-lg border border-line bg-surface p-4 text-sm">
            <h2 className="mb-2 font-medium">Payments</h2>
            {order.payments.length ? (
              <ul className="space-y-1">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span className="text-fg-secondary">
                      {p.provider} · {p.status.toLowerCase()}
                    </span>
                    <span className="tabular-nums">{formatMoney(p.amount, p.currency)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-secondary">No payment recorded yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
