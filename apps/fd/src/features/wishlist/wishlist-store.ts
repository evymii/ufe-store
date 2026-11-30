"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Saved products (heart buttons), kept in this browser until the wishlist API exists
 * (flag `wishlist`; backend needs listed in docs/status.md). Stores product slugs only.
 */
interface WishlistState {
  slugs: string[];
  toggle: (slug: string) => void;
}

export const useWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      slugs: [],
      toggle: (slug) => {
        const { slugs } = get();
        set({ slugs: slugs.includes(slug) ? slugs.filter((s) => s !== slug) : [...slugs, slug] });
      },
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
