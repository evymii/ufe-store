"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Heart } from "lucide-react";
import { MAX_SAVED_PRODUCTS } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { storeApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { ProductCard, ProductCardSkeleton } from "@/features/products/product-card";
import { useWishlist, useWishlistHydrated } from "./wishlist-store";

const S = t.saved;

/** Хадгалсан бараа: the saved products, newest first, loaded live in one request. */
export function SavedPage() {
  const hydrated = useWishlistHydrated();
  const slugs = useWishlist((s) => s.slugs);
  const prune = useWishlist((s) => s.prune);
  const products = useQuery({
    // Sorted so saving/unsaving in another order does not refetch the same set.
    queryKey: ["saved-products", [...slugs].sort()],
    queryFn: () => storeApi.products({ slugs, pageSize: MAX_SAVED_PRODUCTS }),
    enabled: hydrated && slugs.length > 0,
    placeholderData: (prev) => prev,
  });

  // Products the shop no longer lists drop out of the saved list.
  const live = products.isSuccess && !products.isPlaceholderData ? products.data.data : null;
  useEffect(() => {
    if (live) prune(live.map((p) => p.slug));
  }, [live, prune]);

  const clearAll = () => {
    const before = useWishlist.getState().slugs;
    useWishlist.getState().clear();
    toast(S.cleared, {
      action: { label: S.undo, onClick: () => useWishlist.getState().restore(before) },
    });
  };

  const bySlug = new Map((products.data?.data ?? []).map((p) => [p.slug, p]));
  const shown = slugs.flatMap((s) => bySlug.get(s) ?? []);
  const loading = !hydrated || (slugs.length > 0 && !products.data && !products.isError);

  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-10 max-lg:py-5 lg:px-20 lg:py-14">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 max-lg:mb-4 max-lg:gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="type-display-m text-fg">{S.title}</h1>
          <p className="type-body-s text-fg-secondary" aria-live="polite">
            {hydrated && slugs.length > 0 ? `${S.count(slugs.length)} · ${S.note}` : S.note}
          </p>
        </div>
        {hydrated && slugs.length > 1 && (
          <Button variant="outline" size="sm" onClick={clearAll}>
            {S.clear}
          </Button>
        )}
      </header>

      {products.isError ? (
        <div className="type-body-s flex flex-wrap items-center gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-6 text-danger">
          {t.common.loadFailed}
          <Button size="sm" variant="outline" onClick={() => products.refetch()}>
            {t.shop.retry}
          </Button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 max-lg:gap-x-3 max-lg:gap-y-5 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: Math.min(Math.max(slugs.length, 4), 8) }, (_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-canvas">
            <Heart className="size-7 text-fg-tertiary" aria-hidden />
          </span>
          <h2 className="type-heading-m text-fg">{S.empty}</h2>
          <p className="type-body-m text-fg-secondary">{S.emptyBody}</p>
          <Link href={routes.shop()} className={buttonVariants({ className: "mt-3" })}>
            {S.browse}
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 max-lg:gap-x-3 max-lg:gap-y-5 md:grid-cols-3 lg:grid-cols-4">
          {shown.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
