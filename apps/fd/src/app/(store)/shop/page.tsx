import { Suspense } from "react";
import type { Metadata } from "next";
import { ShopPage } from "@/features/products/shop-page";

export const metadata: Metadata = { title: "Shop" };

// Data loads client-side from the API, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-6 py-10 text-sm text-neutral-500">Loading…</div>
      }
    >
      <ShopPage />
    </Suspense>
  );
}
