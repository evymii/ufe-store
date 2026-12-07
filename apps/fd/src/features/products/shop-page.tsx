"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { formatMoney, type ProductFacetsDto } from "@ums/shared";
import { t } from "@/i18n";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/use-media-query";
import { storeApi, type ProductListParams } from "@/lib/api/endpoints";
import { ProductCard, ProductCardSkeleton } from "./product-card";

const S = t.shop;
type Sort = NonNullable<ProductListParams["sort"]>;
const SORTS: Sort[] = ["newest", "price-asc", "price-desc", "name"];

/** Filters live in the URL (shareable, back-button friendly). Prices there are whole tögrög. */
interface Filters {
  colors: string[];
  sizes: string[];
  min?: number;
  max?: number;
  sale: boolean;
  stock: boolean;
}

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);
const num = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : undefined);

function readFilters(p: URLSearchParams): Filters {
  return {
    colors: list(p.get("colors")),
    sizes: list(p.get("sizes")),
    min: num(p.get("min")),
    max: num(p.get("max")),
    sale: p.get("sale") === "1",
    stock: p.get("stock") === "1",
  };
}

const activeCount = (f: Filters) =>
  f.colors.length +
  f.sizes.length +
  (f.min !== undefined || f.max !== undefined ? 1 : 0) +
  (f.sale ? 1 : 0) +
  (f.stock ? 1 : 0);

export function ShopPage() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const isLg = useMediaQuery("(min-width: 1024px)", true);
  const category = params.get("category") ?? undefined;
  const q = params.get("q") ?? "";
  const sort = (params.get("sort") as Sort | null) ?? "newest";
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const filters = readFilters(params);
  const [search, setSearch] = useState(q);
  // A search started elsewhere (the header) changes `q` while this page is open.
  const [shownQ, setShownQ] = useState(q);
  if (q !== shownQ) {
    setShownQ(q);
    if (q !== search.trim()) setSearch(q);
  }
  const [sheetOpen, setSheetOpen] = useState(false);

  const setParam = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in updates)) next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  const setFilters = (f: Partial<Filters>) => {
    const n = { ...filters, ...f };
    setParam({
      colors: n.colors.join(",") || undefined,
      sizes: n.sizes.join(",") || undefined,
      min: n.min !== undefined ? String(n.min) : undefined,
      max: n.max !== undefined ? String(n.max) : undefined,
      sale: n.sale ? "1" : undefined,
      stock: n.stock ? "1" : undefined,
    });
  };
  const clearFilters = () =>
    setParam({
      colors: undefined,
      sizes: undefined,
      min: undefined,
      max: undefined,
      sale: undefined,
      stock: undefined,
    });

  // Debounced search.
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => setParam({ q: search.trim() || undefined }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const categories = useQuery({ queryKey: ["categories"], queryFn: storeApi.categories });
  const facets = useQuery({
    queryKey: ["product-facets", { category, q }],
    queryFn: () => storeApi.facets({ category, q: q || undefined }),
    placeholderData: keepPreviousData,
  });
  const products = useQuery({
    queryKey: ["products", { category, q, sort, page, filters }],
    queryFn: () =>
      storeApi.products({
        category,
        q: q || undefined,
        sort,
        page,
        pageSize: 24,
        colors: filters.colors,
        sizes: filters.sizes,
        minPrice: filters.min !== undefined ? filters.min * 100 : undefined,
        maxPrice: filters.max !== undefined ? filters.max * 100 : undefined,
        onSale: filters.sale,
        inStock: filters.stock,
      }),
    placeholderData: keepPreviousData,
  });

  const total = products.data?.meta.total;
  const nActive = activeCount(filters);
  const panel = facets.data && (
    <FilterPanel facets={facets.data} filters={filters} onChange={setFilters} />
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 max-lg:py-5 sm:px-6">
      <div className="mb-6 flex flex-col gap-6 max-lg:mb-4 max-lg:gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <h1 className="type-display-m">
            {categories.data?.find((c) => c.slug === category)?.name ?? t.common.allProducts}
          </h1>
          <p className="type-body-s text-fg-secondary" aria-live="polite">
            {total !== undefined ? t.common.items(total) : " "}
          </p>
        </div>
        <div className="flex flex-col gap-3 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-2 sm:flex-row sm:items-center">
          <div className="relative max-sm:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-tertiary" />
            <Input
              aria-label={S.search}
              placeholder={S.search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full pl-9 max-lg:h-11 sm:w-64"
            />
          </div>
          <label className="flex min-w-0 items-center">
            <span className="sr-only">{S.sort}</span>
            <select
              value={sort}
              onChange={(e) =>
                setParam({ sort: e.target.value === "newest" ? undefined : e.target.value })
              }
              className="type-body-s h-10 rounded-full border border-line-strong bg-surface px-3 text-fg max-lg:h-11 max-sm:w-full"
            >
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {S.sorts[s]}
                </option>
              ))}
            </select>
          </label>
          {!isLg && (
            <Button
              variant="outline"
              aria-label={S.filters}
              onClick={() => setSheetOpen(true)}
              className="max-lg:h-11 max-sm:min-w-11 max-sm:px-3"
            >
              <SlidersHorizontal />
              {nActive > 0 && (
                <span className="type-label-s grid min-w-5 place-items-center rounded-full bg-brand px-1.5 text-fg-inverse">
                  {nActive}
                </span>
              )}
            </Button>
          )}
        </div>
      </div>

      <div
        className="mb-6 flex flex-wrap gap-2 max-lg:-mx-4 max-lg:mb-4 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:px-4 max-lg:pb-1 sm:max-lg:-mx-6 sm:max-lg:px-6"
        role="tablist"
        aria-label={S.categories}
      >
        {[{ slug: undefined as string | undefined, name: S.all }, ...(categories.data ?? [])].map(
          (c) => (
            <button
              key={c.slug ?? "all"}
              type="button"
              role="tab"
              aria-selected={category === c.slug}
              onClick={() => setParam({ category: c.slug })}
              className={cn(
                "type-label-m h-9 shrink-0 rounded-full border px-4 transition-colors",
                category === c.slug
                  ? "border-inverse bg-inverse text-fg-inverse"
                  : "border-line-strong text-fg hover:border-fg",
              )}
            >
              {c.name}
            </button>
          ),
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {isLg && (
          <aside aria-label={S.filters} className="h-fit space-y-2 lg:sticky lg:top-24">
            <div className="flex items-center justify-end">
              {nActive > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="type-body-s text-fg-brand underline-offset-4 hover:underline"
                >
                  {S.clear}
                </button>
              )}
            </div>
            {panel}
          </aside>
        )}

        <section className="min-w-0 space-y-6">
          {facets.data && nActive > 0 && (
            <ActiveChips
              facets={facets.data}
              filters={filters}
              onChange={setFilters}
              onClear={clearFilters}
            />
          )}
          {products.isError ? (
            <div className="type-body-s rounded-2xl border border-danger/30 bg-danger/5 p-6 text-danger">
              {S.loadFailed}{" "}
              <Button size="sm" variant="outline" onClick={() => products.refetch()}>
                {S.retry}
              </Button>
            </div>
          ) : (
            <div
              className={cn(
                "grid grid-cols-2 gap-x-4 gap-y-10 max-lg:gap-x-3 max-lg:gap-y-5 md:grid-cols-3",
                products.isPlaceholderData && "opacity-60",
              )}
              data-testid="product-grid"
            >
              {products.isLoading &&
                Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}
              {products.data?.data.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
          {products.data && products.data.data.length === 0 && (
            <div className="type-body-m rounded-2xl border border-dashed border-line-strong p-12 text-center text-fg-secondary">
              {S.empty}{" "}
              {nActive > 0 && (
                <button type="button" className="text-fg-brand underline" onClick={clearFilters}>
                  {S.clearAll}
                </button>
              )}
            </div>
          )}

          {products.data && products.data.meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-6">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setParam({ page: String(page - 1) })}
              >
                {S.prev}
              </Button>
              <span className="type-body-s text-fg-secondary">
                {S.page(page, products.data.meta.totalPages)}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= products.data.meta.totalPages}
                onClick={() => setParam({ page: String(page + 1) })}
              >
                {S.next}
              </Button>
            </div>
          )}
        </section>
      </div>

      {!isLg && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl">
            <SheetHeader>
              <SheetTitle>{S.filters}</SheetTitle>
            </SheetHeader>
            <div className="overflow-y-auto px-4">{panel}</div>
            <SheetFooter className="flex-row gap-2">
              <Button variant="outline" className="flex-1" onClick={clearFilters}>
                {S.clear}
              </Button>
              <Button className="flex-1" onClick={() => setSheetOpen(false)}>
                {S.show(total ?? 0)}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

function FilterPanel({
  facets,
  filters,
  onChange,
}: {
  facets: ProductFacetsDto;
  filters: Filters;
  onChange: (f: Partial<Filters>) => void;
}) {
  return (
    <div className="divide-y divide-line">
      {facets.colors.length > 0 && (
        <fieldset className="space-y-2 py-4">
          <legend className="type-label-l mb-2">{S.color}</legend>
          {facets.colors.map((c) => (
            <label key={c.id} className="type-body-s flex cursor-pointer items-center gap-2.5">
              <Checkbox
                checked={filters.colors.includes(c.id)}
                onCheckedChange={() => onChange({ colors: toggle(filters.colors, c.id) })}
              />
              <span
                aria-hidden
                className="size-4 rounded-full ring-1 ring-fg/15 ring-inset"
                style={{ backgroundColor: c.hex }}
              />
              <span className="flex-1 truncate">{c.name}</span>
              <span className="text-fg-tertiary tabular-nums">{c.count}</span>
            </label>
          ))}
        </fieldset>
      )}
      {facets.sizes.length > 0 && (
        <fieldset className="space-y-2 py-4">
          <legend className="type-label-l mb-1">{S.size}</legend>
          <p className="type-body-s text-fg-tertiary">{S.sizeHint}</p>
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <button
                key={s.size}
                type="button"
                aria-pressed={filters.sizes.includes(s.size)}
                onClick={() => onChange({ sizes: toggle(filters.sizes, s.size) })}
                className={cn(
                  "type-label-m h-9 min-w-11 rounded-lg border px-2.5 transition-colors",
                  filters.sizes.includes(s.size)
                    ? "border-brand bg-brand-tint text-fg-brand"
                    : "border-line-strong hover:border-fg",
                )}
              >
                {s.size}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {facets.price && facets.price.max > facets.price.min && (
        <PriceRange
          // Reset the typed values when the range is cleared elsewhere (chip, "clear").
          key={`${filters.min ?? ""}-${filters.max ?? ""}`}
          facets={facets}
          filters={filters}
          onChange={onChange}
        />
      )}
      <fieldset className="space-y-2 py-4">
        {facets.onSale > 0 && (
          <label className="type-body-s flex cursor-pointer items-center gap-2.5">
            <Checkbox
              checked={filters.sale}
              onCheckedChange={(v) => onChange({ sale: v === true })}
            />
            <span className="flex-1">{S.onSale}</span>
            <span className="text-fg-tertiary tabular-nums">{facets.onSale}</span>
          </label>
        )}
        <label className="type-body-s flex cursor-pointer items-center gap-2.5">
          <Checkbox
            checked={filters.stock}
            onCheckedChange={(v) => onChange({ stock: v === true })}
          />
          <span className="flex-1">{S.inStock}</span>
          <span className="text-fg-tertiary tabular-nums">{facets.inStock}</span>
        </label>
      </fieldset>
    </div>
  );
}

/** Whole-tögrög inputs; applied on blur or Enter so typing does not refetch per keystroke. */
function PriceRange({
  facets,
  filters,
  onChange,
}: {
  facets: ProductFacetsDto;
  filters: Filters;
  onChange: (f: Partial<Filters>) => void;
}) {
  const lo = Math.floor(facets.price!.min / 100);
  const hi = Math.ceil(facets.price!.max / 100);
  const [min, setMin] = useState(filters.min !== undefined ? String(filters.min) : "");
  const [max, setMax] = useState(filters.max !== undefined ? String(filters.max) : "");
  const apply = () => {
    const a = min ? Number(min.replace(/\D/g, "")) : undefined;
    const b = max ? Number(max.replace(/\D/g, "")) : undefined;
    onChange({ min: a, max: b !== undefined && a !== undefined && b < a ? a : b });
  };
  const field = (label: string, value: string, set: (v: string) => void, placeholder: number) => (
    <label className="type-body-s flex-1 space-y-1 text-fg-secondary">
      {label}
      <Input
        inputMode="numeric"
        value={value}
        placeholder={placeholder.toLocaleString("en-US")}
        onChange={(e) => set(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={apply}
        onKeyDown={(e) => e.key === "Enter" && apply()}
        className="h-9 tabular-nums"
      />
    </label>
  );
  return (
    <fieldset className="space-y-2 py-4">
      <legend className="type-label-l mb-1">{S.price}</legend>
      <div className="flex gap-2">
        {field(S.priceFrom, min, setMin, lo)}
        {field(S.priceTo, max, setMax, hi)}
      </div>
    </fieldset>
  );
}

function ActiveChips({
  facets,
  filters,
  onChange,
  onClear,
}: {
  facets: ProductFacetsDto;
  filters: Filters;
  onChange: (f: Partial<Filters>) => void;
  onClear: () => void;
}) {
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...filters.colors.map((id) => ({
      key: `c:${id}`,
      label: facets.colors.find((c) => c.id === id)?.name ?? id,
      remove: () => onChange({ colors: filters.colors.filter((x) => x !== id) }),
    })),
    ...filters.sizes.map((s) => ({
      key: `s:${s}`,
      label: s,
      remove: () => onChange({ sizes: filters.sizes.filter((x) => x !== s) }),
    })),
    ...(filters.min !== undefined || filters.max !== undefined
      ? [
          {
            key: "price",
            label: S.priceRange(
              formatMoney((filters.min ?? 0) * 100),
              filters.max !== undefined ? formatMoney(filters.max * 100) : "…",
            ),
            remove: () => onChange({ min: undefined, max: undefined }),
          },
        ]
      : []),
    ...(filters.sale
      ? [{ key: "sale", label: S.onSale, remove: () => onChange({ sale: false }) }]
      : []),
    ...(filters.stock
      ? [{ key: "stock", label: S.inStock, remove: () => onChange({ stock: false }) }]
      : []),
  ];
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <li key={c.key}>
          <button
            type="button"
            onClick={c.remove}
            aria-label={S.remove(c.label)}
            className="type-label-m flex h-8 items-center gap-1.5 rounded-full bg-brand-tint pr-2 pl-3 text-fg-brand"
          >
            {c.label} <X className="size-3.5" />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={onClear}
          className="type-body-s text-fg-secondary underline-offset-4 hover:underline"
        >
          {S.clearAll}
        </button>
      </li>
    </ul>
  );
}
