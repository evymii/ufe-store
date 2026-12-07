"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { MAX_SAVED_PRODUCTS } from "@ums/shared";

/**
 * Хадгалсан бараа: products saved with the heart, kept in this browser (like the cart), newest
 * first. Stores product slugs only; the saved page loads the live products in one request.
 */
interface WishlistState {
  slugs: string[];
  /** Saves or unsaves; "full" when the list is at its limit (nothing changes). */
  toggle: (slug: string) => "saved" | "removed" | "full";
  /** Drops products the shop no longer lists (unpublished or deleted). */
  prune: (keep: string[]) => void;
  clear: () => void;
  /** Puts back a list taken out with `clear` (undo). */
  restore: (slugs: string[]) => void;
}

export const useWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      slugs: [],
      toggle: (slug) => {
        const { slugs } = get();
        if (slugs.includes(slug)) {
          set({ slugs: slugs.filter((s) => s !== slug) });
          return "removed";
        }
        if (slugs.length >= MAX_SAVED_PRODUCTS) return "full";
        set({ slugs: [slug, ...slugs] });
        return "saved";
      },
      prune: (keep) => {
        const live = new Set(keep);
        const { slugs } = get();
        if (slugs.some((s) => !live.has(s))) set({ slugs: slugs.filter((s) => live.has(s)) });
      },
      clear: () => set({ slugs: [] }),
      restore: (slugs) => set({ slugs }),
    }),
    { name: "ufe-wishlist", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);

const subscribeHydration = (cb: () => void) => useWishlist.persist.onFinishHydration(cb);

/** False on the server and until localStorage is read, so first renders match. */
export function useWishlistHydrated() {
  return useSyncExternalStore(
    subscribeHydration,
    () => useWishlist.persist.hasHydrated(),
    () => false,
  );
}

export function useIsSaved(slug: string) {
  const hydrated = useWishlistHydrated();
  const saved = useWishlist((s) => s.slugs.includes(slug));
  return hydrated && saved;
}

/** Saved products, for the header badge (0 until hydrated). */
export function useSavedCount() {
  const hydrated = useWishlistHydrated();
  const count = useWishlist((s) => s.slugs.length);
  return hydrated ? count : 0;
}
