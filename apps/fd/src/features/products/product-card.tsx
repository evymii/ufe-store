import Link from "next/link";
import { Shirt, Sparkles } from "lucide-react";
import { formatMoney, type ProductSummaryDto } from "@ums/shared";

/** Static card (no WebGL per card — one 3D scene per page at most). */
export function ProductCard({ product }: { product: ProductSummaryDto }) {
  return (
    <Link href={`/products/${product.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#efeeea]">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image.url}
            alt={product.image.alt || product.name}
            className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-3 text-neutral-300">
            <Shirt className="size-16 stroke-[1.25] transition duration-500 group-hover:scale-105" />
            <span className="text-[11px] font-medium tracking-[0.2em] uppercase">
              {product.category.name}
            </span>
          </div>
        )}
        {product.customizable && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium shadow-sm">
            <Sparkles className="size-3" /> Customise in 3D
          </span>
        )}
        {!product.inStock && (
          <span className="absolute top-3 right-3 rounded-full bg-neutral-900/85 px-2.5 py-1 text-[11px] font-medium text-white">
            Sold out
          </span>
        )}
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{product.name}</p>
          <p className="text-xs text-neutral-500">{product.category.name}</p>
        </div>
        <p className="text-sm tabular-nums">{formatMoney(product.basePrice, product.currency)}</p>
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div>
      <div className="aspect-[4/5] animate-pulse rounded-2xl bg-neutral-100" />
      <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-neutral-100" />
    </div>
  );
}
