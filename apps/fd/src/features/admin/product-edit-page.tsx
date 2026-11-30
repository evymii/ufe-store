"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Plus, Shapes, Trash2 } from "lucide-react";
import type { AdminProductDto, VariantDto, VariantInput } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { adminApi } from "@/lib/api/endpoints";
import { ErrorState, FilePicker, PageHeader, StatusBadge, useAdminMutation } from "./common";
import { ProductForm } from "./products-page";

export function ProductEditPage({ id }: { id: string }) {
  const router = useRouter();
  const q = useQuery({ queryKey: ["admin", "product", id], queryFn: () => adminApi.product(id) });
  const inv = [
    ["admin", "product", id],
    ["admin", "products"],
  ];
  const update = useAdminMutation(
    (v: Parameters<typeof adminApi.updateProduct>[1]) => adminApi.updateProduct(id, v),
    { invalidate: inv, success: "Product saved" },
  );
  const setStatus = useAdminMutation(
    (s: AdminProductDto["status"]) => adminApi.setProductStatus(id, s),
    { invalidate: inv, success: (p) => `Product ${p.status.toLowerCase()}` },
  );
  const del = useAdminMutation(() => adminApi.deleteProduct(id), {
    invalidate: [["admin", "products"]],
    success: "Product deleted",
    onSuccess: () => router.push("/admin/products"),
  });

  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <p className="text-sm text-neutral-500">Loading…</p>;
  const p = q.data;

  return (
    <>
      <PageHeader
        title={p.name}
        description={`/${p.slug}`}
        actions={
          <>
            <StatusBadge status={p.status} />
            {p.status !== "PUBLISHED" ? (
              <Button
                size="sm"
                onClick={() => setStatus.mutate("PUBLISHED")}
                disabled={setStatus.isPending}
              >
                Publish product
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setStatus.mutate("DRAFT")}
                disabled={setStatus.isPending}
              >
                Unpublish
              </Button>
            )}
            {p.status === "PUBLISHED" && (
              <Link
                href={`/products/${p.slug}`}
                target="_blank"
                className={buttonVariants({ size: "sm", variant: "ghost" })}
              >
                <ExternalLink /> View
              </Link>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                confirm("Delete this product? Orders and designs keep their references.") &&
                del.mutate(undefined)
              }
            >
              <Trash2 />
            </Button>
          </>
        }
      />

      <Link
        href={`/admin/products/${id}/customize`}
        className="mb-6 flex items-center gap-3 rounded-xl border bg-white p-4 transition hover:border-neutral-400"
      >
        <Shapes className="size-5" />
        <div className="flex-1">
          <p className="text-sm font-medium">3D customisation</p>
          <p className="text-xs text-neutral-500">
            {p.publishedConfigVersion
              ? `Version ${p.publishedConfigVersion} is live.`
              : "Not published yet — customers can’t customise this product."}
            {p.publishedConfigVersion && p.hasUnpublishedChanges
              ? " Draft has unpublished changes."
              : ""}
          </p>
        </div>
        <span className="text-sm">Configure →</span>
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-xl border bg-white p-6">
          <h2 className="mb-4 text-sm font-medium">Details</h2>
          <ProductForm
            key={p.updatedAt}
            initial={{
              name: p.name,
              slug: p.slug,
              description: p.description,
              categoryId: p.categoryId,
              basePrice: p.basePrice,
              currency: p.currency,
              featured: p.featured,
            }}
            onSubmit={(v) => update.mutate(v)}
            pending={update.isPending}
            submitLabel="Save details"
          />
        </section>
        <div className="space-y-6">
          <VariantsCard product={p} />
          <ImagesCard product={p} />
        </div>
      </div>
    </>
  );
}

function VariantRow({ productId, v }: { productId: string; v: VariantDto }) {
  const inv = [["admin", "product", productId]];
  const [stock, setStock] = useState(String(v.stock));
  const [delta, setDelta] = useState((v.priceDelta / 100).toFixed(2));
  const upd = useAdminMutation(
    (input: Partial<VariantInput>) => adminApi.updateVariant(productId, v.id, input),
    { invalidate: inv },
  );
  const del = useAdminMutation(() => adminApi.deleteVariant(productId, v.id), {
    invalidate: inv,
    success: "Variant removed",
  });
  return (
    <tr>
      <td className="py-1.5 pr-2 font-medium">{v.size}</td>
      <td className="py-1.5 pr-2 text-xs text-neutral-500">{v.sku}</td>
      <td className="py-1.5 pr-2">
        <Input
          aria-label={`${v.size} stock`}
          type="number"
          min={0}
          value={stock}
          onChange={(e) => setStock(e.target.value)}
          onBlur={() => Number(stock) !== v.stock && upd.mutate({ stock: Number(stock) })}
          className="h-7 w-20"
        />
      </td>
      <td className="py-1.5 pr-2">
        <Input
          aria-label={`${v.size} price delta`}
          type="number"
          step="0.01"
          value={delta}
          onChange={(e) => setDelta(e.target.value)}
          onBlur={() =>
            Math.round(Number(delta) * 100) !== v.priceDelta &&
            upd.mutate({ priceDelta: Math.round(Number(delta) * 100) })
          }
          className="h-7 w-20"
        />
      </td>
      <td className="py-1.5 pr-2">
        <Switch
          checked={v.active}
          onCheckedChange={(a) => upd.mutate({ active: a })}
          aria-label={`${v.size} active`}
        />
      </td>
      <td className="py-1.5 text-right">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Delete variant"
          onClick={() => del.mutate(undefined)}
        >
          <Trash2 />
        </Button>
      </td>
    </tr>
  );
}

function VariantsCard({ product }: { product: AdminProductDto }) {
  const [size, setSize] = useState("");
  const [stock, setStock] = useState("0");
  const create = useAdminMutation(
    () =>
      adminApi.createVariant(product.id, {
        size: size.trim(),
        sku: `${product.slug}-${size}`
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, "")
          .slice(0, 40),
        stock: Number(stock),
        priceDelta: 0,
        sortOrder: product.variants.length,
        active: true,
      }),
    {
      invalidate: [["admin", "product", product.id]],
      success: "Variant added",
      onSuccess: () => {
        setSize("");
        setStock("0");
      },
    },
  );
  return (
    <section className="rounded-xl border bg-white p-6">
      <h2 className="mb-3 text-sm font-medium">Sizes & stock</h2>
      {product.variants.length === 0 && (
        <p className="mb-3 text-xs text-amber-700">Add at least one size before publishing.</p>
      )}
      {product.variants.length > 0 && (
        <table className="mb-4 w-full text-sm">
          <thead className="text-left text-[11px] text-neutral-400">
            <tr>
              <th>Size</th>
              <th>SKU</th>
              <th>Stock</th>
              <th>± Price</th>
              <th>Active</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {product.variants.map((v) => (
              <VariantRow key={v.id} productId={product.id} v={v} />
            ))}
          </tbody>
        </table>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (size.trim()) create.mutate(undefined);
        }}
      >
        <Input
          aria-label="New size"
          placeholder="Size (e.g. M)"
          value={size}
          onChange={(e) => setSize(e.target.value)}
          className="h-8"
        />
        <Input
          aria-label="Initial stock"
          type="number"
          min={0}
          value={stock}
          onChange={(e) => setStock(e.target.value)}
          className="h-8 w-24"
        />
        <Button size="sm" type="submit" disabled={!size.trim() || create.isPending}>
          <Plus /> Add
        </Button>
      </form>
    </section>
  );
}

function ImagesCard({ product }: { product: AdminProductDto }) {
  const inv = [["admin", "product", product.id]];
  const add = useAdminMutation((f: File) => adminApi.addImage(product.id, f, product.name), {
    invalidate: inv,
    success: "Image added",
  });
  const del = useAdminMutation((imageId: string) => adminApi.deleteImage(product.id, imageId), {
    invalidate: inv,
    success: "Image removed",
  });
  return (
    <section className="rounded-xl border bg-white p-6">
      <h2 className="mb-3 text-sm font-medium">Gallery images</h2>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {product.images.map((img) => (
          <div
            key={img.id}
            className="group relative aspect-square overflow-hidden rounded-lg bg-neutral-100"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={img.alt} className="size-full object-cover" />
            <button
              type="button"
              aria-label="Remove image"
              onClick={() => del.mutate(img.id)}
              className="absolute top-1 right-1 hidden rounded bg-white/90 p-1 group-hover:block"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
      <FilePicker
        accept="image/png,image/jpeg,image/webp"
        label="Add image"
        hint="PNG, JPEG or WebP · max 5 MB"
        disabled={add.isPending}
        onFile={(f) => add.mutate(f)}
      />
    </section>
  );
}
