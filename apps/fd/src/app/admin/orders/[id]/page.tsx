import { Suspense } from "react";
import { OrderDetailPage } from "@/features/admin/order-detail-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page({ params }: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-fg-secondary">Loading…</p>}>
      {params.then(({ id }) => (
        <OrderDetailPage id={id} />
      ))}
    </Suspense>
  );
}
