import type { Metadata } from "next";
import { CartPage } from "@/features/cart/cart-page";

export const metadata: Metadata = { title: "Cart" };

// The cart lives in the browser, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return <CartPage />;
}
