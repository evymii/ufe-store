"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { DEFAULT_CURRENCY, formatMoney, type ProductInput, type PublishStatus } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { adminApi } from "@/lib/api/endpoints";
import {
  EmptyState,
  ErrorState,
  NativeSelect,
  PageHeader,
  StatusBadge,
  useAdminMutation,
} from "./common";

export function ProductsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<PublishStatus | "">("");
  const list = useQuery({
    queryKey: ["admin", "products", { q, status }],
    queryFn: () => adminApi.products({ q: q || undefined, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader
        title="Products"
        description="Create, edit and publish catalogue products. Customisation is configured per product."
        actions={
          <Link href="/admin/products/new" className={buttonVariants()}>
            <Plus /> New product
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-neutral-400" />
          <Input
            placeholder="Search products"
            aria-label="Search products"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-64 pl-8"
          />
        </div>
        <NativeSelect
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value as PublishStatus | "")}
          className="w-40"
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Archived</option>
        </NativeSelect>
      </div>
      {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
      {list.data?.data.length === 0 && <EmptyState>No products found.</EmptyState>}
      {!!list.data?.data.length && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs text-neutral-500">
              <tr>
                <th className="px-4 py-2">Product</th>
                <th className="px-4 py-2">Category</th>
                <th className="px-4 py-2">Price</th>
                <th className="px-4 py-2">Variants</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Customisation</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.data.data.map((p) => (
                <tr key={p.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-2.5">
                    <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    <div className="text-xs text-neutral-400">{p.slug}</div>
                  </td>
                  <td className="px-4 py-2.5 text-neutral-600">{p.category.name}</td>
                  <td className="px-4 py-2.5 tabular-nums">
                    {formatMoney(p.basePrice, p.currency)}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{p.variants.length}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    <Link href={`/admin/products/${p.id}/customize`} className="hover:underline">
                      {p.publishedConfigVersion ? (
                        `v${p.publishedConfigVersion} live`
                      ) : (
                        <span className="text-amber-700">Not published</span>
                      )}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function ProductForm({
  initial,
  onSubmit,
  pending,
  submitLabel,
}: {
  initial: ProductInput;
  onSubmit: (v: ProductInput) => void;
  pending: boolean;
  submitLabel: string;
}) {
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: adminApi.categories });
  const [form, setForm] = useState(initial);
  const [price, setPrice] = useState((initial.basePrice / 100).toFixed(2));
  const [slugTouched, setSlugTouched] = useState(!!initial.slug);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ ...form, basePrice: Math.round(Number(price) * 100) });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="p-name">Name</Label>
          <Input
            id="p-name"
            required
            value={form.name}
            onChange={(e) =>
              setForm({
                ...form,
                name: e.target.value,
                slug: slugTouched ? form.slug : slugify(e.target.value),
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-slug">URL slug</Label>
          <Input
            id="p-slug"
            required
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setForm({ ...form, slug: e.target.value });
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-cat">Category</Label>
          <NativeSelect
            id="p-cat"
            required
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
          >
            <option value="" disabled>
              Select…
            </option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.status !== "PUBLISHED" ? ` (${c.status.toLowerCase()})` : ""}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-price">Base price</Label>
            <Input
              id="p-price"
              type="number"
              step="0.01"
              min="0"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-cur">Currency</Label>
            <Input
              id="p-cur"
              maxLength={3}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
            />
          </div>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="p-desc">Description</Label>
        <Textarea
          id="p-desc"
          rows={5}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>
      <label className="flex items-center gap-3 text-sm">
        <Switch
          checked={form.featured}
          onCheckedChange={(v) => setForm({ ...form, featured: v })}
        />{" "}
        Feature on the home page
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

export function NewProductPage() {
  const router = useRouter();
  const create = useAdminMutation((v: ProductInput) => adminApi.createProduct(v), {
    invalidate: [["admin", "products"]],
    success: "Product created as draft",
    onSuccess: (p) => router.push(`/admin/products/${p.id}`),
  });
  return (
    <>
      <PageHeader
        title="New product"
        description="Products start as drafts. Add sizes, then configure customisation and publish."
      />
      <div className="rounded-xl border bg-white p-6">
        <ProductForm
          initial={{
            name: "",
            slug: "",
            description: "",
            categoryId: "",
            basePrice: 0,
            currency: DEFAULT_CURRENCY,
            featured: false,
          }}
          onSubmit={(v) => create.mutate(v)}
          pending={create.isPending}
          submitLabel="Create product"
        />
      </div>
    </>
  );
}
