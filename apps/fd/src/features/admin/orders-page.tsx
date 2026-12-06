"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { formatMoney, ORDER_STATUS_LABELS, ORDER_STATUSES, type OrderStatus } from "@ums/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { adminApi } from "@/lib/api/endpoints";
import { EmptyState, ErrorState, PageHeader } from "./common";
import { Pager } from "./misc-pages";

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "bg-warning/10 text-warning border-warning/30",
  PAID: "bg-sky-50 text-sky-700 border-sky-200",
  IN_REVIEW: "bg-violet-50 text-violet-700 border-violet-200",
  IN_PRODUCTION: "bg-indigo-50 text-indigo-700 border-indigo-200",
  READY_FOR_PICKUP: "bg-teal-50 text-teal-700 border-teal-200",
  PICKED_UP: "bg-success/10 text-success border-success/30",
  CANCELLED: "bg-canvas text-fg-secondary border-line",
  REFUNDED: "bg-danger/5 text-danger border-danger/30",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge variant="outline" className={cn("font-medium", ORDER_STATUS_STYLES[status])}>
      {ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}

export function OrdersPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | undefined>();
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["admin", "orders", { page, status, search }],
    queryFn: () => adminApi.orders({ page, status, q: search.trim() || undefined }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Orders"
        description="Guest checkouts arrive as “Awaiting payment”. Mark them paid once payment is received, then move them through production and shipping."
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Input
          placeholder="Search number, email or name…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="lg:w-72"
          aria-label="Search orders"
        />
        <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Filter by status">
          {[undefined, ...ORDER_STATUSES].map((s) => (
            <button
              key={s ?? "all"}
              type="button"
              role="tab"
              aria-selected={status === s}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs",
                status === s
                  ? "border-inverse bg-inverse text-fg-inverse"
                  : "border-line bg-surface text-fg-secondary hover:border-line-strong",
              )}
            >
              {s ? ORDER_STATUS_LABELS[s] : "All"}
            </button>
          ))}
        </div>
      </div>
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.data.length === 0 && (
        <EmptyState>
          {status || search ? "No orders match these filters." : "No orders yet."}
        </EmptyState>
      )}
      {!!q.data?.data.length && (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-canvas text-left text-xs text-fg-secondary">
              <tr>
                <th className="px-4 py-2">Order</th>
                <th className="px-4 py-2">Placed</th>
                <th className="px-4 py-2">Customer</th>
                <th className="px-4 py-2">Items</th>
                <th className="px-4 py-2 text-right">Total</th>
                <th className="px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {q.data.data.map((o) => (
                <tr key={o.id} className="hover:bg-canvas">
                  <td className="px-4 py-2">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-mono font-medium underline-offset-4 hover:underline"
                    >
                      {o.number}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-xs whitespace-nowrap text-fg-secondary">
                    {new Date(o.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2">
                    <p>{o.customerName}</p>
                    <p className="text-xs text-fg-secondary">{o.email}</p>
                  </td>
                  <td className="px-4 py-2 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      {o.itemCount}
                      {o.customized && (
                        <Sparkles className="size-3.5 text-violet-600" aria-label="Customised" />
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {formatMoney(o.total, o.currency)}
                  </td>
                  <td className="px-4 py-2">
                    <OrderStatusBadge status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} totalPages={q.data?.meta.totalPages ?? 1} onPage={setPage} />
    </>
  );
}
