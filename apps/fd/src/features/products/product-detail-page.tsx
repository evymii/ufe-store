"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Minus, Plus, ShoppingBag, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { formatMoney, MAX_LINE_QUANTITY, type ProductDetailDto } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/features/cart/cart-store";
import { storeApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { SaveButton } from "@/features/wishlist/save-button";
import { ProductImage } from "./product-card";

/**
 * The product page sells the product as photographed: photos, size, quantity, add to cart. The
 * 3D editor is a separate, optional path: when the admin has set up customisation for the product
 * a card links to it, and nothing 3D loads here.
 */
export function ProductDetailPage({ slug }: { slug: string }) {
  const product = useQuery({ queryKey: ["product", slug], queryFn: () => storeApi.product(slug) });

  if (product.isError) {
    const notFound = product.error instanceof ApiError && product.error.status === 404;
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-6 px-4 py-24 text-center">
        <h1 className="type-heading-m text-fg">
          {notFound ? t.product.notFound : t.common.loadFailed}
        </h1>
        <Link href={routes.shop()} className={buttonVariants({ variant: "outline" })}>
          {t.product.backToShop}
        </Link>
      </div>
    );
  }
  if (!product.data)
    return (
      <div className="mx-auto grid max-w-screen-2xl gap-10 px-4 py-10 lg:grid-cols-2 lg:px-20">
        <Skeleton className="aspect-[4/5] rounded-xl" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  return <ProductView product={product.data} />;
}

function ProductView({ product: p }: { product: ProductDetailDto }) {
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const router = useRouter();
  const selected = p.variants.find((v) => v.size === size);
  const price = p.basePrice + (selected?.priceDelta ?? 0);

  const addToCart = () => {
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
    if (!added) return void toast.error(t.product.cartFull);
    toast.success(t.product.added(p.name, selected.size), {
      action: { label: t.product.viewCart, onClick: () => router.push(routes.cart()) },
    });
  };

  return (
    <div className="mx-auto grid max-w-screen-2xl items-start gap-10 px-4 py-10 max-lg:gap-5 max-lg:py-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16 lg:px-20 lg:py-14">
      <Gallery product={p} />

      <div className="flex flex-col gap-8 max-lg:gap-5 lg:sticky lg:top-24">
        <div className="flex flex-col gap-2">
          <Link
            href={routes.shop({ category: p.category.slug })}
            className="type-label-s text-fg-secondary uppercase hover:text-fg"
          >
            {p.category.name}
          </Link>
          <h1 className="type-display-s text-fg">{p.name}</h1>
          <p className="type-heading-s flex items-baseline gap-3 tabular-nums">
            <span className={p.compareAtPrice !== null ? "text-danger" : "text-fg"}>
              {formatMoney(price, p.currency)}
            </span>
            {p.compareAtPrice !== null && (
              <s className="type-body-m text-fg-tertiary">
                {formatMoney(p.compareAtPrice, p.currency)}
              </s>
            )}
          </p>
        </div>

        <fieldset className="flex flex-col gap-3 max-lg:gap-2">
          <legend className="type-label-m mb-3 text-fg max-lg:mb-2">{t.product.sizes}</legend>
          <div className="flex flex-wrap gap-2">
            {p.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={!v.available}
                onClick={() => setSize(v.size)}
                aria-pressed={size === v.size}
                className="type-label-m inline-flex h-11 min-w-14 items-center justify-center gap-1 rounded-full border border-line-strong bg-surface px-4 text-fg transition-colors hover:border-fg disabled:cursor-not-allowed disabled:text-fg-tertiary disabled:line-through disabled:hover:border-line-strong aria-pressed:border-inverse aria-pressed:bg-inverse aria-pressed:text-fg-inverse"
              >
                {v.size}
                {v.priceDelta > 0 && (
                  <span className="type-label-s opacity-70">
                    {t.product.surcharge(formatMoney(v.priceDelta, p.currency))}
                  </span>
                )}
              </button>
            ))}
          </div>
          {!p.inStock && <p className="type-body-s text-danger">{t.product.soldOutNote}</p>}
        </fieldset>

        <div className="flex flex-wrap items-center gap-3 max-lg:gap-2">
          <div
            role="group"
            aria-label={t.product.quantity}
            className="flex h-12 items-center rounded-full border border-line-strong max-lg:h-11"
          >
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t.product.decrease}
              disabled={qty <= 1}
              onClick={() => setQty(qty - 1)}
            >
              <Minus />
            </Button>
            <span className="type-label-m w-8 text-center tabular-nums">{qty}</span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t.product.increase}
              disabled={qty >= MAX_LINE_QUANTITY}
              onClick={() => setQty(qty + 1)}
            >
              <Plus />
            </Button>
          </div>
          <Button
            size="lg"
            className="flex-1"
            disabled={!selected || !selected.available}
            onClick={addToCart}
          >
            <ShoppingBag /> {selected ? t.product.addToCart : t.product.chooseSize}
          </Button>
          <SaveButton product={p} variant="page" className="max-lg:size-11" />
        </div>

        {p.customizable && (
          <section
            aria-labelledby="customise-title"
            className="flex flex-col items-start gap-3 rounded-xl bg-brand-tint p-5 max-lg:gap-2 max-lg:p-4"
          >
            <h2 id="customise-title" className="type-label-l flex items-center gap-2 text-fg">
              <Sparkles className="size-4.5 text-fg-brand" /> {t.product.customise.title}
            </h2>
            <p className="type-body-s text-fg-secondary">{t.product.customise.body}</p>
            <Link href={routes.editor(p.slug)} className={buttonVariants({ variant: "outline" })}>
              {t.product.customise.cta} <ArrowRight />
            </Link>
          </section>
        )}

        {p.description && (
          <div className="flex flex-col gap-2 border-t border-line pt-6 max-lg:pt-4">
            <h2 className="type-label-m text-fg">{t.product.details}</h2>
            <p className="type-body-m whitespace-pre-line text-fg-secondary">{p.description}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** The admin's product photos: one large, thumbnails to switch; a neutral tile when none. */
function Gallery({ product: p }: { product: ProductDetailDto }) {
  const [index, setIndex] = useState(0);
  const current = p.images[index] ?? p.images[0];
  return (
    <div className="flex flex-col gap-3 max-lg:gap-2">
      <div className="aspect-[4/5] overflow-hidden rounded-xl bg-canvas">
        <ProductImage product={{ name: p.name, image: current ?? null }} />
      </div>
      {p.images.length > 1 && (
        <div
          role="group"
          aria-label={t.product.photos}
          className="flex flex-wrap gap-2 max-lg:-mx-4 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:px-4"
        >
          {p.images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              aria-label={t.product.photo(i + 1, p.images.length)}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={cn(
                "size-18 shrink-0 overflow-hidden rounded-md border-2 bg-canvas transition-colors max-lg:size-14",
                i === index ? "border-fg" : "border-transparent hover:border-line-strong",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
