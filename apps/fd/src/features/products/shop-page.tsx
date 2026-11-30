"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { storeApi, type ProductListParams } from "@/lib/api/endpoints";
import { ProductCard, ProductCardSkeleton } from "./product-card";

const SORTS: { value: NonNullable<ProductListParams["sort"]>; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name" },
];

export function ShopPage() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const category = params.get("category") ?? undefined;
  const q = params.get("q") ?? "";
  const sort = (params.get("sort") as ProductListParams["sort"]) ?? "newest";
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const [search, setSearch] = useState(q);

  const setParam = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in updates)) next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  // Debounced search.
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => setParam({ q: search.trim() || undefined }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const categories = useQuery({ queryKey: ["categories"], queryFn: storeApi.categories });
  const products = useQuery({
    queryKey: ["products", { category, q, sort, page }],
    queryFn: () => storeApi.products({ category, q: q || undefined, sort, page, pageSize: 24 }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight">
            {categories.data?.find((c) => c.slug === category)?.name ?? "All products"}
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            {products.data ? `${products.data.meta.total} items` : " "}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-neutral-400" />
            <Input
              aria-label="Search products"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full pl-8 sm:w-64"
            />
          </div>
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) =>
              setParam({ sort: e.target.value === "newest" ? undefined : e.target.value })
            }
            className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-8 flex flex-wrap gap-2" role="tablist" aria-label="Categories">
        {[{ slug: undefined as string | undefined, name: "All" }, ...(categories.data ?? [])].map(
          (c) => (
            <button
              key={c.slug ?? "all"}
              type="button"
              role="tab"
              aria-selected={category === c.slug}
              onClick={() => setParam({ category: c.slug })}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm transition",
                category === c.slug
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-200 hover:border-neutral-400",
              )}
            >
              {c.name}
            </button>
          ),
        )}
      </div>

      {products.isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          Couldn’t load products: {(products.error as Error).message}{" "}
          <Button size="sm" variant="outline" onClick={() => products.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div
          className={cn(
            "grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4",
            products.isPlaceholderData && "opacity-60",
          )}
        >
          {products.isLoading &&
            Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}
          {products.data?.data.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
      {products.data && products.data.data.length === 0 && (
        <div className="rounded-2xl border border-dashed p-12 text-center text-sm text-neutral-500">
          No products match your filters.
        </div>
      )}

      {products.data && products.data.meta.totalPages > 1 && (
        <div className="mt-12 flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setParam({ page: String(page - 1) })}
          >
            Previous
          </Button>
          <span className="text-sm text-neutral-500">
            Page {page} of {products.data.meta.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= products.data.meta.totalPages}
            onClick={() => setParam({ page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
