"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CheckCircle2,
  ExternalLink,
  Rocket,
  Trash2,
  X,
} from "lucide-react";
import {
  slugify,
  type AdminProductDto,
  type ProductInput,
  type VariantDto,
  type VariantInput,
} from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  ErrorState,
  FilePicker,
  LoadingState,
  PageHeader,
  Panel,
  ProductThumb,
  StatusBadge,
  useAdminMutation,
} from "./common";
import {
  CategoryChips,
  Field,
  PriceInput,
  ReadinessList,
  SizePresets,
  StockStepper,
  StoreCardPreview,
  readinessKey,
  useReadiness,
} from "./product-parts";

/** Every query a product mutation can make stale. */
export const productQueryKeys = (id: string) => [
  ["admin", "product", id],
  ["admin", "products"],
  ["admin", "customization", id],
];

/* Header -------------------------------------------------------------------------------------- */

/**
 * Shared top of the product screens: name, status, the single Publish button (product + 3D
 * customisation together) and the Product / 3D customisation tabs.
 */
export function ProductWorkspaceHeader({
  product: p,
  tab,
}: {
  product: AdminProductDto;
  tab: "product" | "customize";
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const readiness = useReadiness(p.id);
  const keys = productQueryKeys(p.id);
  const goLive = useAdminMutation(() => adminApi.goLive(p.id), {
    invalidate: [...keys, readinessKey(p.id)],
    success: () => `${p.name} is live`,
    onSuccess: (r) => qc.setQueryData(readinessKey(p.id), r),
  });
  const unpublish = useAdminMutation(() => adminApi.setProductStatus(p.id, "DRAFT"), {
    invalidate: [...keys, readinessKey(p.id)],
    success: "Taken out of the store",
  });
  const del = useAdminMutation(() => adminApi.deleteProduct(p.id), {
    invalidate: [["admin", "products"]],
    success: "Product deleted",
    onSuccess: () => router.push(routes.adminProducts()),
  });

  const r = readiness.data;
  const publishLabel = p.status === "PUBLISHED" ? "Publish changes" : "Publish";

  return (
    <div className="mb-6">
      <PageHeader
        eyebrow={
          <Link
            href={routes.adminProducts()}
            className="type-label-m inline-flex items-center gap-1 text-fg-secondary hover:text-fg"
          >
            <ArrowLeft className="size-4" /> Products
          </Link>
        }
        title={p.name}
        actions={
          <>
            {!r?.live && <StatusBadge status={p.status} />}
            {p.status === "PUBLISHED" && (
              <Link
                href={routes.product(p.slug)}
                target="_blank"
                className={buttonVariants({ size: "sm", variant: "ghost" })}
              >
                <ExternalLink /> View in store
              </Link>
            )}
            {p.status === "PUBLISHED" && (
              <Button
                size="sm"
                variant="outline"
                disabled={unpublish.isPending}
                onClick={() => unpublish.mutate(undefined)}
              >
                Unpublish
              </Button>
            )}
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Delete product"
              onClick={() =>
                confirm(`Delete “${p.name}”? Orders and saved designs keep their references.`) &&
                del.mutate(undefined)
              }
            >
              <Trash2 />
            </Button>
            {r?.live ? (
              <span className="type-label-m inline-flex h-8 items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 text-success">
                <CheckCircle2 className="size-4" /> Up to date
              </span>
            ) : (
              <Button
                size="sm"
                disabled={!r || !r.canGoLive || goLive.isPending}
                title={r && !r.canGoLive ? "Finish the checklist first" : undefined}
                onClick={() => goLive.mutate(undefined)}
              >
                <Rocket />
                {goLive.isPending ? "Publishing…" : publishLabel}
              </Button>
            )}
          </>
        }
      />
      <nav aria-label="Product sections" className="flex gap-1 border-b border-line">
        {(
          [
            ["product", "Product", routes.adminProduct(p.id)],
            ["customize", "3D customisation", routes.adminProductCustomize(p.id)],
          ] as const
        ).map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={tab === key ? "page" : undefined}
            className={cn(
              "type-label-m -mb-px inline-flex h-10 items-center gap-2 border-b-2 px-3 transition-colors",
              tab === key
                ? "border-brand text-fg"
                : "border-transparent text-fg-secondary hover:text-fg",
            )}
          >
            {label}
            {key === "customize" && r?.customization === "draft" && (
              <span className="size-1.5 rounded-full bg-warning" aria-label="unpublished changes" />
            )}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/* Product tab --------------------------------------------------------------------------------- */

export function ProductEditPage({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["admin", "product", id], queryFn: () => adminApi.product(id) });
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <LoadingState />;
  return (
    <>
      <ProductWorkspaceHeader product={q.data} tab="product" />
      {/* Remount the form when the saved product changes underneath it. */}
      <ProductEditor key={q.data.updatedAt} product={q.data} />
    </>
  );
}

const detailsOf = (p: AdminProductDto): ProductInput => ({
  name: p.name,
  slug: p.slug,
  description: p.description,
  categoryId: p.categoryId,
  basePrice: p.basePrice,
  compareAtPrice: p.compareAtPrice,
  currency: p.currency,
  featured: p.featured,
});

function ProductEditor({ product: p }: { product: AdminProductDto }) {
  const saved = detailsOf(p);
  const [form, setForm] = useState(saved);
  const readiness = useReadiness(p.id);
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: adminApi.categories });
  const dirty = (Object.keys(saved) as (keyof ProductInput)[]).some((k) => form[k] !== saved[k]);
  const update = useAdminMutation((v: ProductInput) => adminApi.updateProduct(p.id, v), {
    invalidate: [...productQueryKeys(p.id), readinessKey(p.id)],
    success: "Saved",
  });
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5">
        <Panel title="Details">
          <form
            id="product-details"
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              update.mutate(form);
            }}
          >
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <Field label="Name" htmlFor="p-name">
                <Input
                  id="p-name"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  className="h-10"
                />
              </Field>
              <Field label="Price" htmlFor="p-price">
                <PriceInput
                  id="p-price"
                  value={form.basePrice}
                  onChange={(v) => set("basePrice", v)}
                />
              </Field>
            </div>
            <Field
              label="Price before sale (optional)"
              htmlFor="p-compare"
              hint={
                form.compareAtPrice !== null && form.compareAtPrice <= form.basePrice
                  ? "Must be higher than the price — or leave empty when the product is not on sale."
                  : "Shown crossed out in the shop with a “Хямдрал” tag. Leave empty for no sale."
              }
            >
              <PriceInput
                id="p-compare"
                value={form.compareAtPrice ?? 0}
                onChange={(v) => set("compareAtPrice", v || null)}
                className="sm:w-56"
              />
            </Field>
            <Field
              label="URL"
              htmlFor="p-slug"
              hint={
                p.status === "PUBLISHED"
                  ? "Changing the URL of a live product breaks links people already shared."
                  : undefined
              }
            >
              <div className="flex items-center rounded-lg border border-input focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40">
                <span className="pl-3 text-sm text-fg-tertiary">/products/</span>
                <input
                  id="p-slug"
                  required
                  value={form.slug}
                  onChange={(e) =>
                    set("slug", slugify(e.target.value) || e.target.value.toLowerCase())
                  }
                  className="h-10 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none"
                />
              </div>
            </Field>
            <Field label="Category">
              <CategoryChips value={form.categoryId} onChange={(v) => set("categoryId", v)} />
            </Field>
            <Field label="Description" htmlFor="p-desc">
              <Textarea
                id="p-desc"
                rows={4}
                maxLength={5000}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
            <label className="flex items-center gap-3">
              <Switch checked={form.featured} onCheckedChange={(v) => set("featured", v)} />
              <span className="type-body-s">Feature in the home page collection</span>
            </label>
          </form>
        </Panel>

        <VariantsPanel product={p} />
        <PhotosPanel product={p} />
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6">
        <StoreCardPreview
          name={form.name}
          price={form.basePrice}
          category={categories.data?.find((c) => c.id === form.categoryId)?.name}
          imageUrl={p.images[0]?.url}
          sizes={p.variants.filter((v) => v.active).map((v) => v.size)}
          customizable={!!p.publishedConfigVersion}
        />
        <Panel title="Ready to sell?">
          {readiness.data ? (
            <ReadinessList
              items={readiness.data.items.map((i) => ({
                ...i,
                href: i.key === "customization" ? routes.adminProductCustomize(p.id) : `#${i.key}`,
              }))}
            />
          ) : (
            <LoadingState label="Checking…" />
          )}
        </Panel>
        <Link
          href={routes.adminProductCustomize(p.id)}
          className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4 transition-colors hover:border-line-strong"
        >
          <span className="grid size-10 place-items-center rounded-md bg-brand-tint text-fg-brand">
            <Box className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="type-label-m block">3D customisation</span>
            <span className="block truncate text-xs text-fg-secondary">
              {p.publishedConfigVersion
                ? `Version ${p.publishedConfigVersion} live`
                : "Model, colours, print areas"}
            </span>
          </span>
          <ArrowRight className="size-4 text-fg-tertiary" />
        </Link>
      </aside>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:left-60">
          <div className="mx-auto flex max-w-7xl items-center justify-end gap-3 px-4 py-3 sm:px-8">
            <span className="type-body-s mr-auto text-fg-secondary">Unsaved changes</span>
            <Button variant="ghost" size="sm" onClick={() => setForm(saved)}>
              Discard
            </Button>
            <Button size="sm" type="submit" form="product-details" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* Sizes --------------------------------------------------------------------------------------- */

function VariantsPanel({ product }: { product: AdminProductDto }) {
  const [showPrices, setShowPrices] = useState(product.variants.some((v) => v.priceDelta !== 0));
  const inv = [...productQueryKeys(product.id), readinessKey(product.id)];
  const create = useAdminMutation(
    (size: string) =>
      adminApi.createVariant(product.id, {
        size,
        stock: 0,
        priceDelta: 0,
        sortOrder: product.variants.length,
        active: true,
      }),
    { invalidate: inv, success: (v) => `Size ${(v as VariantDto).size} added` },
  );
  const total = product.variants.filter((v) => v.active).reduce((n, v) => n + v.stock, 0);
  return (
    <Panel
      id="sizes"
      title="Sizes & stock"
      description={`${product.variants.length} sizes · ${total} pcs on sale`}
      action={
        <label className="flex items-center gap-2 text-xs text-fg-secondary">
          <Switch checked={showPrices} onCheckedChange={setShowPrices} />
          Price by size
        </label>
      }
    >
      <div className="space-y-4">
        <SizePresets
          selected={product.variants.map((v) => v.size)}
          onToggle={(s) =>
            !product.variants.some((v) => v.size.toUpperCase() === s) && create.mutate(s)
          }
          onAdd={(s) => create.mutate(s)}
        />
        {product.variants.length > 0 && (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
            {product.variants.map((v) => (
              <VariantCell key={v.id} productId={product.id} v={v} showPrice={showPrices} />
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

function VariantCell({
  productId,
  v,
  showPrice,
}: {
  productId: string;
  v: VariantDto;
  showPrice: boolean;
}) {
  const inv = [["admin", "product", productId], ["admin", "products"], readinessKey(productId)];
  const [stock, setStock] = useState(v.stock);
  const [delta, setDelta] = useState(v.priceDelta);
  const upd = useAdminMutation(
    (input: Partial<VariantInput>) => adminApi.updateVariant(productId, v.id, input),
    { invalidate: inv },
  );
  const del = useAdminMutation(() => adminApi.deleteVariant(productId, v.id), {
    invalidate: inv,
    success: `Size ${v.size} removed`,
  });
  return (
    <div
      className={cn(
        "space-y-2 rounded-md border p-2.5 transition-colors",
        v.active ? "border-line bg-canvas/60" : "border-dashed border-line-strong bg-surface",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className={cn("type-label-l", !v.active && "text-fg-tertiary")}>{v.size}</span>
        <div className="flex items-center gap-1">
          <Switch
            size="sm"
            checked={v.active}
            onCheckedChange={(a) => upd.mutate({ active: a })}
            aria-label={`${v.size} on sale`}
          />
          <button
            type="button"
            aria-label={`Remove size ${v.size}`}
            onClick={() => confirm(`Remove size ${v.size}?`) && del.mutate(undefined)}
            className="grid size-6 place-items-center text-fg-tertiary hover:text-danger"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>
      <StockStepper
        label={`${v.size} stock`}
        value={stock}
        onChange={setStock}
        onCommit={(n) => n !== v.stock && upd.mutate({ stock: n })}
      />
      {showPrice && (
        <div className="relative">
          <Input
            aria-label={`${v.size} price difference`}
            inputMode="numeric"
            value={delta ? String(delta / 100) : ""}
            placeholder="± 0"
            onChange={(e) => {
              const raw = e.target.value.replace(/[^\d-]/g, "").replace(/(?!^)-/g, "");
              setDelta(raw === "-" || raw === "" ? 0 : Number(raw) * 100);
            }}
            onBlur={() => delta !== v.priceDelta && upd.mutate({ priceDelta: delta })}
            className="h-8 pr-6 text-right text-sm tabular-nums"
          />
          <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-fg-tertiary">
            ₮
          </span>
        </div>
      )}
      {v.active && v.stock === 0 && <p className="text-[11px] text-warning">Sold out</p>}
    </div>
  );
}

/* Photos -------------------------------------------------------------------------------------- */

function PhotosPanel({ product }: { product: AdminProductDto }) {
  const inv = [...productQueryKeys(product.id), readinessKey(product.id)];
  const add = useAdminMutation(
    async (files: File[]) => {
      for (const f of files) await adminApi.addImage(product.id, f, product.name);
      return files.length;
    },
    { invalidate: inv, success: (n) => (n > 1 ? `${n} photos added` : "Photo added") },
  );
  const del = useAdminMutation((imageId: string) => adminApi.deleteImage(product.id, imageId), {
    invalidate: inv,
    success: "Photo removed",
  });
  return (
    <Panel id="photos" title="Photos" description="The first photo is the shop card image.">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        {product.images.map((img, i) => (
          <div key={img.id} className="group relative">
            <ProductThumb url={img.url} alt={img.alt} className="aspect-square rounded-md" />
            {i === 0 && (
              <span className="type-label-s absolute bottom-1.5 left-1.5 rounded-full bg-surface px-1.5 py-0.5 text-[10px]">
                Cover
              </span>
            )}
            <button
              type="button"
              aria-label="Remove photo"
              onClick={() => del.mutate(img.id)}
              className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-surface/90 text-fg-secondary opacity-0 transition group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        <FilePicker
          multiple
          accept="image/png,image/jpeg,image/webp"
          label={add.isPending ? "Uploading…" : product.images.length ? "Add more" : "Add photos"}
          hint="PNG, JPEG, WebP · 5 MB"
          disabled={add.isPending}
          onFiles={(files) => add.mutate(files)}
          className={cn(
            "aspect-square p-2",
            product.images.length === 0 && "col-span-full aspect-auto py-8",
          )}
        />
      </div>
    </Panel>
  );
}
