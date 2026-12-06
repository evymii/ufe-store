"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { formatMoney } from "@ums/shared";
import { adminApi } from "@/lib/api/endpoints";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PageHeader } from "./common";

export function DashboardPage() {
  const q = useQuery({ queryKey: ["admin", "dashboard"], queryFn: adminApi.dashboard });
  const d = q.data;
  const cards = d
    ? [
        {
          label: "Awaiting payment",
          value: d.orders.awaitingPayment,
          sub: "orders to confirm",
          href: "/admin/orders",
        },
        {
          label: "Open orders",
          value: d.orders.open,
          sub: "paid, not shipped",
          href: "/admin/orders",
        },
        {
          label: "Revenue",
          value: formatMoney(d.orders.revenue, d.orders.currency),
          sub: `from ${d.orders.total} order${d.orders.total === 1 ? "" : "s"} (paid)`,
          href: "/admin/orders",
        },
        {
          label: "Products",
          value: `${d.products.published}/${d.products.total}`,
          sub: "published / total",
          href: "/admin/products",
        },
        {
          label: "3D models",
          value: `${d.models.valid}/${d.models.total}`,
          sub: "valid / total",
          href: "/admin/models",
        },
        { label: "Logos", value: d.logos, sub: "in library", href: "/admin/logos" },
        { label: "Fonts", value: d.fonts, sub: "in library", href: "/admin/fonts" },
        { label: "Colours", value: d.colors, sub: "in palette", href: "/admin/colors" },
        { label: "Customers", value: d.customers, sub: "accounts", href: "/admin/customers" },
        { label: "Saved designs", value: d.designs, sub: "by customers", href: "/admin/customers" },
      ]
    : [];
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Orders, catalogue and customisation health at a glance."
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {q.isLoading && Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="rounded-lg border border-line bg-surface p-4 transition hover:border-line-strong"
          >
            <p className="text-xs text-fg-secondary">{c.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{c.value}</p>
            <p className="text-[11px] text-fg-tertiary">{c.sub}</p>
          </Link>
        ))}
      </div>
      <section className="mt-8 rounded-lg border border-line bg-surface">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-medium">Recent activity</h2>
          <Link href="/admin/audit" className="text-xs text-fg-secondary hover:text-fg">
            Full audit log →
          </Link>
        </div>
        <ul className="divide-y text-sm">
          {d?.recentAudit.length === 0 && (
            <li className="px-4 py-6 text-center text-fg-secondary">No activity yet.</li>
          )}
          {d?.recentAudit.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
              <code className="rounded bg-canvas px-1.5 py-0.5 text-xs">{a.action}</code>
              <span className="text-fg-secondary">{a.actor?.email ?? "system"}</span>
              <span className="ml-auto text-xs text-fg-tertiary">
                {new Date(a.createdAt).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
