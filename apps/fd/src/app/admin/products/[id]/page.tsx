import { Suspense } from "react";
import { ProductEditPage } from "@/features/admin/product-workspace";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<p className="type-body-s text-fg-secondary">Loading…</p>}>
      {params.then(({ id }) => (
        <ProductEditPage id={id} />
      ))}
    </Suspense>
  );
}
