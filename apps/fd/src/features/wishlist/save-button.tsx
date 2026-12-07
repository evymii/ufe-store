"use client";

import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { MAX_SAVED_PRODUCTS } from "@ums/shared";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { useIsSaved, useWishlist } from "./wishlist-store";

/**
 * The heart: saves the product to Хадгалсан бараа (or takes it out) and says so in a toast with
 * a way to the saved page. `card` floats on a product photo; `page` sits by "add to cart".
 */
export function SaveButton({
  product,
  variant,
  className,
}: {
  product: { slug: string; name: string };
  variant: "card" | "page";
  className?: string;
}) {
  const router = useRouter();
  const saved = useIsSaved(product.slug);
  const onClick = () => {
    const result = useWishlist.getState().toggle(product.slug);
    if (result === "full") return void toast.error(t.saved.full(MAX_SAVED_PRODUCTS));
    if (result === "removed") return void toast(t.saved.removed(product.name));
    toast.success(t.saved.added(product.name), {
      action: { label: t.saved.view, onClick: () => router.push(routes.saved()) },
    });
  };
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? t.product.unsave(product.name) : t.product.save(product.name)}
      onClick={onClick}
      className={cn(
        "grid shrink-0 place-items-center rounded-full text-fg transition-colors hover:text-danger aria-pressed:text-danger",
        variant === "card"
          ? "size-10 bg-surface shadow-sm"
          : "size-12 border border-line-strong bg-surface hover:border-fg",
        className,
      )}
    >
      <Heart className={cn(variant === "card" ? "size-4.5" : "size-5", saved && "fill-current")} />
    </button>
  );
}
