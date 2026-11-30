import { Suspense } from "react";
import { ProductEditPage } from "@/features/admin/product-edit-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
      {params.then(({ id }) => (
        <ProductEditPage id={id} />
      ))}
    </Suspense>
  );
}
