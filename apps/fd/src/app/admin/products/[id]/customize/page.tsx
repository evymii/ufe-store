import { Suspense } from "react";
import { CustomizationPage } from "@/features/admin/customization-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page({ params }: PageProps<"/admin/products/[id]/customize">) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
      {params.then(({ id }) => (
        <CustomizationPage productId={id} />
      ))}
    </Suspense>
  );
}
