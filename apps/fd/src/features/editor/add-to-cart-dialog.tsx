"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { formatMoney, MAX_LINE_QUANTITY, validateDesignAgainstConfig } from "@ums/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { storeApi } from "@/lib/api/endpoints";
import { useCart } from "@/features/cart/cart-store";
import { useEditorStore } from "./state/editor-store";

/** Adds the current design (a snapshot of it) to the cart in a chosen size. No sign-in needed. */
export function AddToCartButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <ShoppingBag /> <span className="hidden sm:inline">Add to cart</span>
      </Button>
      {open && <AddToCartDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function AddToCartDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const config = useEditorStore((s) => s.config)!;
  const product = useQuery({
    queryKey: ["product", config.productSlug],
    queryFn: () => storeApi.product(config.productSlug),
  });
  const [variantId, setVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const p = product.data;
  const selected = p?.variants.find((v) => v.id === variantId);

  const add = () => {
    const { doc, design } = useEditorStore.getState();
    if (!p || !selected || !doc) return;
    const issues = validateDesignAgainstConfig(doc, config);
    if (issues.length) return setError(issues[0]!.message);
    const ok = useCart.getState().add({
      productId: p.id,
      variantId: selected.id,
      slug: p.slug,
      name: p.name,
      size: selected.size,
      imageUrl: p.images[0]?.url ?? null,
      unitPrice: p.basePrice + selected.priceDelta,
      currency: p.currency,
      quantity: qty,
      design: doc,
      designName: design.name.trim() || undefined,
    });
    if (!ok) return setError("Your cart is full — check out or remove an item first.");
    toast.success("Design added to your cart", {
      action: { label: "View cart", onClick: () => router.push("/cart") },
    });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add to cart</DialogTitle>
          <DialogDescription>
            Your design is added exactly as it looks now. Further edits won’t change the cart.
          </DialogDescription>
        </DialogHeader>
        {product.isError && <p className="text-sm text-red-600">Couldn’t load sizes.</p>}
        {p && (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">Size</p>
              <div className="flex flex-wrap gap-2">
                {p.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!v.available}
                    aria-pressed={variantId === v.id}
                    onClick={() => {
                      setVariantId(v.id);
                      setError(null);
                    }}
                    className={cn(
                      "min-w-12 rounded-lg border px-3 py-2 text-sm disabled:cursor-not-allowed disabled:text-neutral-300 disabled:line-through",
                      variantId === v.id
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "border-neutral-200 hover:border-neutral-400",
                    )}
                  >
                    {v.size}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center rounded-lg border">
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
              <p className="text-lg font-medium tabular-nums">
                {formatMoney((p.basePrice + (selected?.priceDelta ?? 0)) * qty, p.currency)}
              </p>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={add} disabled={!selected}>
            {selected ? "Add to cart" : "Choose a size"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
