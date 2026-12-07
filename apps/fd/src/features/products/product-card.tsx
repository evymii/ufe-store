"use client";

import Link from "next/link";
import { Plus, Shirt } from "lucide-react";
import { formatMoney, type ProductSummaryDto } from "@ums/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { SaveButton } from "@/features/wishlist/save-button";

/**
 * Product image, or a neutral tile until product photos exist. Figma shows a garment
 * placeholder here; it is never redrawn as an illustration (see docs/status.md).
 */
export function ProductImage({
  product,
  className,
}: {
  product: Pick<ProductSummaryDto, "image" | "name">;
  className?: string;
}) {
  return product.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={product.image.url}
      alt={product.image.alt || product.name}
      className={cn("size-full object-cover", className)}
    />
  ) : (
    <div className={cn("grid size-full place-items-center", className)} aria-hidden>
      <Shirt className="size-20 stroke-1 text-line-strong" />
    </div>
  );
}

/** Figma "Product card": static image tile (one 3D scene per page at most). */
export function ProductCard({ product }: { product: ProductSummaryDto }) {
  const href = routes.product(product.slug);
  return (
    <div className="flex flex-col gap-3 max-lg:gap-2">
      <div className="relative aspect-[296/340] overflow-hidden rounded-lg bg-canvas">
        <Link href={href} tabIndex={-1} aria-hidden className="block size-full">
          <ProductImage product={product} className="transition duration-500 hover:scale-[1.03]" />
        </Link>
        <SaveButton
          product={product}
          variant="card"
          className="absolute top-3 right-3 max-lg:top-2 max-lg:right-2 max-lg:size-8"
        />
        <div className="absolute bottom-3 left-3 flex gap-1.5 max-lg:bottom-2 max-lg:left-2">
          {product.compareAtPrice !== null && product.inStock && (
            <Badge variant="tag" className="bg-danger text-fg-inverse">
              {t.product.sale}
            </Badge>
          )}
          {!product.inStock ? (
            <Badge variant="tag" className="text-danger">
              {t.product.soldOut}
            </Badge>
          ) : (
            product.customizable && <Badge variant="tag">{t.product.tag3d}</Badge>
          )}
        </div>
      </div>
      <div className="flex items-start gap-2">
        <Link href={href} className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="type-label-l truncate text-fg max-lg:line-clamp-2 max-lg:whitespace-normal">
            {product.name}
          </span>
          <span className="type-body-m flex items-baseline gap-2 tabular-nums">
            <span className={product.compareAtPrice !== null ? "text-danger" : "text-fg-secondary"}>
              {formatMoney(product.basePrice, product.currency)}
            </span>
            {product.compareAtPrice !== null && (
              <s
                className="type-body-s text-fg-tertiary"
                aria-label={t.product.wasPrice(
                  formatMoney(product.compareAtPrice, product.currency),
                )}
              >
                {formatMoney(product.compareAtPrice, product.currency)}
              </s>
            )}
          </span>
          {product.colors.length > 1 && <ColorDots colors={product.colors} />}
        </Link>
        {/* Size is chosen on the product page, so "quick add" opens it. */}
        <Link
          href={href}
          aria-label={t.product.quickAdd(product.name)}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-fg transition-colors hover:bg-brand hover:text-fg-inverse max-lg:size-8"
        >
          <Plus className="size-4.5" />
        </Link>
      </div>
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[296/340] animate-pulse rounded-lg bg-canvas" />
      <div className="h-5 w-2/3 animate-pulse rounded-sm bg-canvas" />
    </div>
  );
}

const MAX_DOTS = 5;

/** The garment colours on offer, as small dots (names for screen readers and on hover). */
function ColorDots({ colors }: { colors: ProductSummaryDto["colors"] }) {
  const names = colors.map((c) => c.name).join(", ");
  return (
    <span className="flex items-center gap-1" aria-label={t.product.colors(names)} title={names}>
      {colors.slice(0, MAX_DOTS).map((c) => (
        <span
          key={c.id}
          aria-hidden
          className="size-3 rounded-full ring-1 ring-fg/15 ring-inset"
          style={{ backgroundColor: c.hex }}
        />
      ))}
      {colors.length > MAX_DOTS && (
        <span aria-hidden className="type-body-s text-fg-tertiary">
          {t.product.moreColors(colors.length - MAX_DOTS)}
        </span>
      )}
    </span>
  );
}
