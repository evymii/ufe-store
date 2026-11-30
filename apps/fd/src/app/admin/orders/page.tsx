import { OrdersPage } from "@/features/admin/orders-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <OrdersPage />;
}
