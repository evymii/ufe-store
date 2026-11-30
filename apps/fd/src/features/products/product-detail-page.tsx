"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Minus, Plus, ShoppingBag, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { formatMoney, MAX_LINE_QUANTITY } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { useCart } from "@/features/cart/cart-store";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { storeApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";

const ProductPreview3D = dynamic(
  () => import("./product-preview-3d").then((m) => m.ProductPreview3D),
  {
    ssr: false,
    loading: () => <div className="size-full animate-pulse bg-[#efeeea]" />,
  },
);

export function ProductDetailPage({ slug }: { slug: string }) {
  const product = useQuery({ queryKey: ["product", slug], queryFn: () => storeApi.product(slug) });
  const config = useQuery({
    queryKey: ["configuration", slug],
    queryFn: () => storeApi.configuration(slug),
    enabled: !!product.data?.customizable,
  });
  const [imageIndex, setImageIndex] = useState(-1); // -1 = 3D view when available
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const router = useRouter();

  if (product.isError) {
    const nf = product.error instanceof ApiError && product.error.status === 404;
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold">
          {nf ? "Product not found" : "Couldn’t load this product"}
        </h1>
        <Link href="/shop" className={cn(buttonVariants({ variant: "outline" }), "mt-6")}>
          Back to shop
        </Link>
      </div>
    );
  }
  if (!product.data)
    return (
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2">
        <Skeleton className="aspect-square rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );

  const p = product.data;
  const show3D = p.customizable && imageIndex === -1;
  const selected = p.variants.find((v) => v.size === size);
  const price = p.basePrice + (selected?.priceDelta ?? 0);

  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.15fr_1fr]">
      <div className="space-y-3">
        <div className="relative aspect-square overflow-hidden rounded-3xl bg-[#efeeea]">
          {show3D ? (
            config.data ? (
              <ProductPreview3D config={config.data} autoRotate={false} />
            ) : (
              <div className="size-full animate-pulse" />
            )
          ) : p.images[imageIndex] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.images[imageIndex]!.url}
              alt={p.images[imageIndex]!.alt || p.name}
              className="size-full object-cover"
            />
          ) : (
            <div className="grid size-full place-items-center text-6xl font-semibold text-neutral-300">
              NU
            </div>
          )}
          {show3D && (
            <span className="absolute bottom-3 left-3 rounded-full bg-white/85 px-3 py-1 text-xs text-neutral-600">
              3D · drag to rotate
            </span>
          )}
        </div>
        {(p.images.length > 0 || p.customizable) && (
          <div className="flex gap-2">
            {p.customizable && (
              <button
                type="button"
                onClick={() => setImageIndex(-1)}
                className={cn(
                  "grid size-16 place-items-center rounded-xl border text-xs font-medium",
                  imageIndex === -1 ? "border-neutral-900" : "border-neutral-200",
                )}
              >
                3D
              </button>
            )}
            {p.images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setImageIndex(i)}
                className={cn(
                  "size-16 overflow-hidden rounded-xl border",
                  imageIndex === i ? "border-neutral-900" : "border-neutral-200",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-8 lg:pt-6">
        <div className="space-y-2">
          <Link
            href={`/shop?category=${p.category.slug}`}
            className="text-xs font-medium uppercase tracking-[0.2em] text-neutral-500"
          >
            {p.category.name}
          </Link>
          <h1 className="text-4xl font-semibold tracking-tight">{p.name}</h1>
          <p className="text-xl tabular-nums">{formatMoney(price, p.currency)}</p>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium">Sizes</p>
          <div className="flex flex-wrap gap-2">
            {p.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={!v.available}
                onClick={() => setSize(v.size)}
                aria-pressed={size === v.size}
                className={cn(
                  "min-w-14 rounded-lg border px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:text-neutral-300 disabled:line-through",
                  size === v.size
                    ? "border-neutral-900 bg-neutral-900 text-white"
                    : "border-neutral-200 hover:border-neutral-400",
                )}
              >
                {v.size}
                {v.priceDelta > 0 && (
                  <span className="ml-1 text-[10px] opacity-70">
                    +{formatMoney(v.priceDelta, p.currency)}
                  </span>
                )}
              </button>
            ))}
          </div>
          {!p.inStock && <p className="text-xs text-neutral-500">Currently sold out.</p>}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-11 items-center rounded-lg border">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Decrease quantity"
              disabled={qty <= 1}
              onClick={() => setQty(qty - 1)}
            >
              <Minus />
            </Button>
            <span className="w-8 text-center text-sm tabular-nums">{qty}</span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Increase quantity"
              disabled={qty >= MAX_LINE_QUANTITY}
              onClick={() => setQty(qty + 1)}
            >
              <Plus />
            </Button>
          </div>
          <Button
            size="lg"
            variant={p.customizable ? "outline" : "default"}
            className="h-11 flex-1"
            disabled={!selected || !selected.available}
            onClick={() => {
              if (!selected) return;
              const added = useCart.getState().add({
                productId: p.id,
                variantId: selected.id,
                slug: p.slug,
                name: p.name,
                size: selected.size,
                imageUrl: p.images[0]?.url ?? null,
                unitPrice: price,
                currency: p.currency,
                quantity: qty,
              });
              if (!added)
                return void toast.error("Your cart is full — check out or remove an item");
              toast.success(`Added ${p.name} (${selected.size}) to your cart`, {
                action: { label: "View cart", onClick: () => router.push("/cart") },
              });
            }}
          >
            <ShoppingBag />{" "}
            {selected ? (p.customizable ? "Add plain to cart" : "Add to cart") : "Choose a size"}
          </Button>
        </div>

        {p.customizable ? (
          <div className="space-y-3 rounded-2xl border border-neutral-200 p-5">
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="size-4" /> Make it yours in 3D
            </div>
            <ul className="space-y-1.5 text-sm text-neutral-600">
              {[
                "Choose colours for every panel",
                "Place official university marks",
                "Add your name or class year",
              ].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-3.5 text-emerald-600" /> {t}
                </li>
              ))}
            </ul>
            <Link
              href={`/editor/${p.slug}`}
              className={cn(buttonVariants({ size: "lg" }), "h-11 w-full")}
            >
              Customise this {p.category.name.replace(/s$/, "").toLowerCase()} <ArrowRight />
            </Link>
          </div>
        ) : null}

        <div className="space-y-2">
          <p className="text-sm font-medium">Details</p>
          <p className="text-sm leading-relaxed whitespace-pre-line text-neutral-600">
            {p.description}
          </p>
        </div>
      </div>
    </div>
  );
}
