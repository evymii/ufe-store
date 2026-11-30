import type { Metadata } from "next";
import { CheckoutPage } from "@/features/cart/checkout-page";

export const metadata: Metadata = { title: "Checkout" };

// The cart lives in the browser, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return <CheckoutPage />;
}
