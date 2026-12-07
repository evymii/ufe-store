"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
  type CartLineInput,
  type DesignDocument,
} from "@ums/shared";

/**
 * The cart lives in the browser so guests can shop without an account. Prices stored here are
 * for display only — the API re-prices every line (and re-validates designs) at quote/checkout.
 */
export interface CartLine {
  id: string;
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  size: string;
  imageUrl: string | null;
  unitPrice: number;
  currency: string;
  quantity: number;
  design?: DesignDocument;
  designName?: string;
  /** Lines added together from one design in several sizes share this id (shown grouped). */
  groupId?: string;
  /** Small front-view render of the design (display only, never sent to the API). */
  previewUrl?: string;
  addedAt: string;
}

interface CartState {
  lines: CartLine[];
  /** Returns false when the cart is full. */
  add: (line: Omit<CartLine, "id" | "addedAt">) => boolean;
  /** Adds several lines at once, all or nothing. Returns false when they don't fit. */
  addMany: (lines: Omit<CartLine, "id" | "addedAt">[]) => boolean;
  setQuantity: (id: string, quantity: number) => void;
  remove: (id: string) => void;
  clear: () => void;
}

const clampQty = (q: number) => Math.max(1, Math.min(MAX_LINE_QUANTITY, Math.round(q) || 1));

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      add: (line) => {
        const { lines } = get();
        // Plain garments of the same size merge; each customised design stays its own line.
        const same = !line.design
          ? lines.find((l) => !l.design && l.variantId === line.variantId)
          : undefined;
        if (same) {
          set({
            lines: lines.map((l) =>
              l.id === same.id
                ? { ...l, ...line, quantity: clampQty(l.quantity + line.quantity) }
                : l,
            ),
          });
          return true;
        }
        if (lines.length >= MAX_CART_LINES) return false;
        set({
          lines: [
            ...lines,
            {
              ...line,
              // Snapshot the design so later edits in the editor don't change the cart line.
              design: line.design ? structuredClone(line.design) : undefined,
              quantity: clampQty(line.quantity),
              id: crypto.randomUUID(),
              addedAt: new Date().toISOString(),
            },
          ],
        });
        return true;
      },
      addMany: (lines) => {
        const free = MAX_CART_LINES - get().lines.length;
        const fresh = lines.filter(
          (l) => l.design || !get().lines.some((x) => !x.design && x.variantId === l.variantId),
        ).length;
        if (fresh > free) return false;
        for (const l of lines) get().add(l);
        return true;
      },
      setQuantity: (id, quantity) =>
        set({
          lines: get().lines.map((l) => (l.id === id ? { ...l, quantity: clampQty(quantity) } : l)),
        }),
      remove: (id) => set({ lines: get().lines.filter((l) => l.id !== id) }),
      clear: () => set({ lines: [] }),
    }),
    {
      name: "ums-cart",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines }),
    },
  ),
);

/** API payload for the current cart. */
export const toCartInput = (lines: CartLine[]): CartLineInput[] =>
  lines.map((l) => ({
    productId: l.productId,
    variantId: l.variantId,
    quantity: l.quantity,
    design: l.design,
    designName: l.designName,
  }));

/** True once the persisted cart has loaded (avoids SSR/client hydration mismatches). */
export function useCartHydrated() {
  return useSyncExternalStore(
    (cb) => useCart.persist.onFinishHydration(cb),
    () => useCart.persist.hasHydrated(),
    () => false,
  );
}

export function useCartCount() {
  const hydrated = useCartHydrated();
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.quantity, 0));
  return hydrated ? count : 0;
}
