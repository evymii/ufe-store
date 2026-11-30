import { Suspense } from "react";
import { ProductDetailPage } from "@/features/products/product-detail-page";

// Data loads client-side from the API, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page({ params }: PageProps<"/products/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-6 py-10 text-sm text-neutral-500">Loading…</div>
      }
    >
      {params.then(({ slug }) => (
        <ProductDetailPage slug={slug} />
      ))}
    </Suspense>
  );
}
