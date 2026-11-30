import { InventoryPage } from "@/features/admin/inventory-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <InventoryPage />;
}
