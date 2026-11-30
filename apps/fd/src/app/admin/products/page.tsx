import type { Metadata } from "next";
import { ProductsPage } from "@/features/admin/products-page";

export const metadata: Metadata = { title: "Products" };

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <ProductsPage />;
}
