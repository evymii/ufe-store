"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Box, Package, Plus, Search } from "lucide-react";
import { formatMoney, type AdminProductDto, type PublishStatus } from "@ums/shared";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, PageHeader, ProductThumb, StatusBadge } from "./common";

const FILTERS: { value: PublishStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "PUBLISHED", label: "Live" },
  { value: "DRAFT", label: "Drafts" },
  { value: "ARCHIVED", label: "Archived" },
];

/** Low enough to deserve a nudge on the card. */
const LOW_STOCK = 5;

export function ProductsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<PublishStatus | "">("");
  const list = useQuery({
    queryKey: ["admin", "products", { q, status }],
    queryFn: () => adminApi.products({ q: q || undefined, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];

  return (
    <>
      <PageHeader
        title="Products"
        description="Everything sold in the store. Open a product to edit details, sizes, photos and its 3D customisation."
        actions={
          <Link href={routes.adminNewProduct()} className={buttonVariants()}>
            <Plus /> New product
          </Link>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-tertiary" />
          <Input
            placeholder="Search products"
            aria-label="Search products"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-10 rounded-full bg-surface pl-9"
          />
        </div>
        <div
          role="radiogroup"
          aria-label="Filter by status"
          className="flex rounded-full border border-line bg-surface p-1"
        >
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={status === f.value}
              onClick={() => setStatus(f.value)}
              className={cn(
                "type-label-m h-8 rounded-full px-3.5 transition-colors",
                status === f.value
                  ? "bg-inverse text-fg-inverse"
                  : "text-fg-secondary hover:text-fg",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        {list.data && (
          <span className="text-xs text-fg-tertiary sm:ml-auto">
            {list.data.meta?.total ?? rows.length} products
          </span>
        )}
      </div>

      {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
      {list.data && rows.length === 0 && (
        <EmptyState
          icon={<Package className="size-8" strokeWidth={1.25} />}
          action={
            !q && !status ? (
              <Link href={routes.adminNewProduct()} className={buttonVariants({ size: "sm" })}>
                <Plus /> Create the first product
              </Link>
            ) : undefined
          }
        >
          {q || status ? "No products match." : "No products yet."}
        </EmptyState>
      )}
      {rows.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {rows.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      )}
      {list.isLoading && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="aspect-[4/5] animate-pulse rounded-lg bg-surface" />
          ))}
        </div>
      )}
    </>
  );
}

function ProductCard({ product: p }: { product: AdminProductDto }) {
  const active = p.variants.filter((v) => v.active);
  const stock = active.reduce((n, v) => n + v.stock, 0);
  return (
    <Link
      href={routes.adminProduct(p.id)}
      className="group block overflow-hidden rounded-lg border border-line bg-surface transition-shadow hover:shadow-[0_8px_24px_-12px_rgb(14_16_20/0.25)] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <div className="relative">
        <ProductThumb
          url={p.images[0]?.url}
          alt=""
          className="aspect-[4/3] transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <div className="absolute top-2.5 left-2.5">
          <StatusBadge status={p.status} />
        </div>
        {p.featured && (
          <span className="type-label-s absolute top-2.5 right-2.5 rounded-full bg-surface px-2 py-1 text-fg-brand">
            Featured
          </span>
        )}
      </div>
      <div className="space-y-1 p-3.5">
        <p className="type-label-l truncate">{p.name}</p>
        <p className="type-body-s truncate text-fg-secondary">
          {p.category.name} ·{" "}
          <span className="tabular-nums">{formatMoney(p.basePrice, p.currency)}</span>
        </p>
        <div className="flex items-center justify-between gap-2 pt-1.5 text-xs">
          <span
            className={cn(
              "tabular-nums",
              active.length === 0 || stock <= LOW_STOCK ? "text-warning" : "text-fg-tertiary",
            )}
          >
            {active.length === 0 ? "No sizes" : `${active.length} sizes · ${stock} pcs`}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1",
              p.publishedConfigVersion ? "text-fg-brand" : "text-fg-tertiary",
            )}
          >
            <Box className="size-3.5" />
            {p.publishedConfigVersion ? `3D v${p.publishedConfigVersion}` : "No 3D"}
          </span>
        </div>
      </div>
    </Link>
  );
}
