"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Check, Copy, Rocket, Sparkles, X } from "lucide-react";
import {
  DEFAULT_CURRENCY,
  slugify,
  type AdminProductDto,
  type ProductCreateInput,
  type SizeStock,
} from "@ums/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { FilePicker, Panel, PageHeader, ProductThumb, errorText } from "./common";
import {
  CategoryChips,
  Field,
  PriceInput,
  ReadinessList,
  SizeRunEditor,
  StoreCardPreview,
} from "./product-parts";

interface Photo {
  file: File;
  url: string;
}

/**
 * One screen from nothing to a live product: fill the details, tap the sizes, drop photos (what
 * customers buy from), and optionally switch on the 3D editor by copying a live product's setup —
 * then save a draft or publish directly.
 */
export function NewProductPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: adminApi.categories });
  const products = useQuery({
    queryKey: ["admin", "products", { templates: true }],
    queryFn: () => adminApi.products({}),
  });
  const templates = useMemo(
    () => products.data?.data.filter((p) => p.publishedConfigVersion !== null) ?? [],
    [products.data],
  );

  const [templateId, setTemplateId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [editingSlug, setEditingSlug] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [price, setPrice] = useState(0);
  const [description, setDescription] = useState("");
  const [featured, setFeatured] = useState(false);
  const [sizes, setSizes] = useState<SizeStock[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);

  // Object URLs are released when a photo is removed or the page is left.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const template = templates.find((t) => t.id === templateId) ?? null;
  const category = categories.data?.find((c) => c.id === categoryId);

  /** Copying a product also pre-fills what is usually the same; anything typed is kept. */
  const chooseTemplate = (t: AdminProductDto | null) => {
    setTemplateId(t?.id ?? null);
    if (!t) return;
    if (!categoryId) setCategoryId(t.categoryId);
    if (!price) setPrice(t.basePrice);
    if (!sizes.length)
      setSizes(t.variants.filter((v) => v.active).map((v) => ({ size: v.size, stock: 0 })));
  };

  const canSave = !!name.trim() && !!slug && !!categoryId;
  const canPublish = canSave && price > 0 && sizes.length > 0 && photos.length > 0;

  const submit = useMutation({
    mutationFn: async (publish: boolean) => {
      const input: ProductCreateInput = {
        name: name.trim(),
        slug,
        description: description.trim(),
        categoryId,
        basePrice: price,
        // A new product starts at its regular price; a sale is set later in the workspace.
        compareAtPrice: null,
        currency: DEFAULT_CURRENCY,
        featured,
        sizes,
        templateProductId: templateId,
      };
      const product = await adminApi.createProduct(input);
      const problems: string[] = [];
      for (const p of photos) {
        try {
          await adminApi.addImage(product.id, p.file, product.name);
        } catch (err) {
          problems.push(`${p.file.name}: ${errorText(err)}`);
        }
      }
      let live = false;
      if (publish) {
        try {
          live = (await adminApi.goLive(product.id)).live;
        } catch (err) {
          problems.push(errorText(err));
        }
      }
      return { product, live, problems };
    },
    onSuccess: ({ product, live, problems }) => {
      void qc.invalidateQueries({ queryKey: ["admin", "products"] });
      toast.success(
        live ? `${product.name} is live in the store` : `${product.name} saved as draft`,
      );
      for (const p of problems) toast.error(p, { duration: 10_000 });
      router.push(routes.adminProduct(product.id));
    },
    onError: (err) => toast.error(errorText(err), { duration: 8000 }),
  });

  const checklist = [
    { key: "basics", ok: canSave, required: true, message: "Name and category" },
    {
      key: "price",
      ok: price > 0,
      required: true,
      message: price > 0 ? "Price set" : "Set a price to publish",
    },
    {
      key: "sizes",
      ok: sizes.length > 0,
      required: true,
      message: sizes.length ? `${sizes.length} sizes ready` : "Pick at least one size to publish",
    },
    {
      key: "photos",
      ok: photos.length > 0,
      required: true,
      message: photos.length ? `${photos.length} photos` : "Add a photo to publish",
    },
    {
      key: "3d",
      ok: !!template,
      required: false,
      message: template ? `3D editor copied from ${template.name}` : "3D editor — optional",
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          <Link
            href={routes.adminProducts()}
            className="type-label-m inline-flex items-center gap-1 text-fg-secondary hover:text-fg"
          >
            <ArrowLeft className="size-4" /> Products
          </Link>
        }
        title="New product"
        description="Everything on one page. Customers buy from the photos; the 3D editor is an optional extra."
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form
          id="new-product"
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) submit.mutate(false);
          }}
        >
          <Panel title="Details">
            <div className="space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="p-name" className="type-label-m block">
                  Name
                </label>
                <Input
                  id="p-name"
                  required
                  autoFocus
                  maxLength={120}
                  placeholder="e.g. UFE Classic Hoodie"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slugEdited) setSlug(slugify(e.target.value));
                  }}
                  className="type-body-l h-12"
                />
                <div className="flex min-h-7 items-center gap-1 text-xs text-fg-tertiary">
                  {editingSlug ? (
                    <>
                      <span>/products/</span>
                      <Input
                        aria-label="URL slug"
                        value={slug}
                        onChange={(e) => {
                          setSlugEdited(true);
                          setSlug(slugify(e.target.value) || e.target.value.toLowerCase());
                        }}
                        onBlur={() => setEditingSlug(false)}
                        autoFocus
                        className="h-7 max-w-64 text-xs"
                      />
                    </>
                  ) : (
                    <>
                      <span className="truncate">/products/{slug || "…"}</span>
                      <button
                        type="button"
                        onClick={() => setEditingSlug(true)}
                        className="text-fg-brand hover:underline"
                      >
                        Edit URL
                      </button>
                    </>
                  )}
                </div>
              </div>

              <Field label="Category">
                <CategoryChips value={categoryId} onChange={setCategoryId} />
              </Field>

              <div className="grid gap-5 sm:grid-cols-[14rem_1fr]">
                <Field label="Price" htmlFor="p-price" hint="Before size surcharges">
                  <PriceInput id="p-price" value={price} onChange={setPrice} />
                </Field>
                <Field label="Home page">
                  <label className="flex h-10 items-center gap-3 rounded-lg border border-line px-3">
                    <Switch checked={featured} onCheckedChange={setFeatured} />
                    <span className="type-body-s">Feature in the home page collection</span>
                  </label>
                </Field>
              </div>

              <Field
                label="Description"
                htmlFor="p-desc"
                hint="Optional · shown on the product page"
              >
                <Textarea
                  id="p-desc"
                  rows={3}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Fabric, fit, care…"
                />
              </Field>
            </div>
          </Panel>

          <Panel
            title="Sizes & stock"
            description="Tap the sizes you sell; set opening stock per size or for all at once."
          >
            <SizeRunEditor value={sizes} onChange={setSizes} />
          </Panel>

          <Panel title="Photos" description="The first photo is the shop card image.">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
              {photos.map((p, i) => (
                <div key={p.url} className="group relative">
                  <ProductThumb url={p.url} className="aspect-square rounded-md" />
                  {i === 0 && (
                    <span className="type-label-s absolute bottom-1.5 left-1.5 rounded-full bg-surface px-1.5 py-0.5 text-[10px]">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${p.file.name}`}
                    onClick={() => {
                      URL.revokeObjectURL(p.url);
                      setPhotos(photos.filter((x) => x !== p));
                    }}
                    className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-surface/90 text-fg-secondary opacity-0 transition group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              <FilePicker
                multiple
                accept="image/png,image/jpeg,image/webp"
                label={photos.length ? "Add more" : "Add photos"}
                hint="PNG, JPEG, WebP · 5 MB"
                onFiles={(files) =>
                  setPhotos([
                    ...photos,
                    ...files.map((file) => ({ file, url: URL.createObjectURL(file) })),
                  ])
                }
                className={cn(
                  "aspect-square p-2",
                  photos.length === 0 && "col-span-full aspect-auto py-8",
                )}
              />
            </div>
          </Panel>
          <Panel
            title="3D editor (optional)"
            description="Let customers personalise this product in the editor by copying a live product's 3D model, colour zones, print areas, logos and fonts. Leave it off to sell from the photos only; you can add it later from the product's 3D tab."
          >
            <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
              <TemplateCard
                selected={!templateId}
                onSelect={() => chooseTemplate(null)}
                title="Off"
                subtitle="Photos only"
                icon={<Sparkles className="size-6" />}
              />
              {templates.map((t) => (
                <TemplateCard
                  key={t.id}
                  selected={t.id === templateId}
                  onSelect={() => chooseTemplate(t)}
                  title={t.name}
                  subtitle={`${t.category.name} · 3D v${t.publishedConfigVersion}`}
                  imageUrl={t.images[0]?.url}
                />
              ))}
              {products.isLoading && (
                <div className="h-36 w-32 shrink-0 animate-pulse rounded-md bg-canvas" />
              )}
            </div>
          </Panel>
        </form>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <StoreCardPreview
            name={name}
            price={price}
            category={category?.name}
            imageUrl={photos[0]?.url}
            sizes={sizes.map((s) => s.size)}
            customizable={!!template}
          />
          <Panel>
            <ReadinessList items={checklist} />
            <div className="mt-5 space-y-2">
              <Button
                type="button"
                className="w-full"
                disabled={!canPublish || submit.isPending}
                onClick={() => submit.mutate(true)}
              >
                <Rocket />{" "}
                {submit.isPending && submit.variables ? "Publishing…" : "Create & publish"}
              </Button>
              <Button
                type="submit"
                form="new-product"
                variant="outline"
                className="w-full"
                disabled={!canSave || submit.isPending}
              >
                {submit.isPending && !submit.variables ? "Saving…" : "Save as draft"}
              </Button>
            </div>
            <p className="mt-3 text-xs text-fg-tertiary">
              {template
                ? "Publishing also releases the copied 3D setup, so customers can design on it right away."
                : "Sold from its photos. Switch on the 3D editor any time from the product's 3D tab."}
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function TemplateCard({
  selected,
  onSelect,
  title,
  subtitle,
  imageUrl,
  icon,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  subtitle: string;
  imageUrl?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`3D editor: ${title}`}
      onClick={onSelect}
      className={cn(
        "relative w-32 shrink-0 snap-start overflow-hidden rounded-md border-2 bg-surface text-left transition-colors",
        selected ? "border-brand" : "border-line hover:border-line-strong",
      )}
    >
      {icon ? (
        <div className="grid aspect-[4/3] place-items-center bg-canvas text-fg-tertiary">
          {icon}
        </div>
      ) : (
        <ProductThumb url={imageUrl} className="aspect-[4/3]" />
      )}
      <div className="p-2">
        <p className="type-label-m truncate">{title}</p>
        <p className="truncate text-xs text-fg-tertiary">{subtitle}</p>
      </div>
      {selected && (
        <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-brand text-fg-inverse">
          {icon ? <Check className="size-3" strokeWidth={3} /> : <Copy className="size-3" />}
        </span>
      )}
    </button>
  );
}
