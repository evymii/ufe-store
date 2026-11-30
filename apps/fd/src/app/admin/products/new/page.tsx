import { NewProductPage } from "@/features/admin/products-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <NewProductPage />;
}
