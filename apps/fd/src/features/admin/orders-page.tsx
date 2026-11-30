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
  PENDING_PAYMENT: "bg-amber-50 text-amber-800 border-amber-200",
  PAID: "bg-sky-50 text-sky-700 border-sky-200",
  IN_REVIEW: "bg-violet-50 text-violet-700 border-violet-200",
  IN_PRODUCTION: "bg-indigo-50 text-indigo-700 border-indigo-200",
  SHIPPED: "bg-teal-50 text-teal-700 border-teal-200",
  DELIVERED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-neutral-100 text-neutral-500 border-neutral-200",
  REFUNDED: "bg-red-50 text-red-700 border-red-200",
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
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400",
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
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs text-neutral-500">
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
                <tr key={o.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-2">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-mono font-medium underline-offset-4 hover:underline"
                    >
                      {o.number}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-xs whitespace-nowrap text-neutral-500">
                    {new Date(o.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2">
                    <p>{o.customerName}</p>
                    <p className="text-xs text-neutral-500">{o.email}</p>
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
