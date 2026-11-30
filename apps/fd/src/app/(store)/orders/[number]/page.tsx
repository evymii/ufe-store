import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderConfirmationPage } from "@/features/cart/order-confirmation-page";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

// Order data loads client-side from the API.
export const instant = false;

export default function Page({ params }: PageProps<"/orders/[number]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-6 py-12 text-sm text-neutral-500">Loading…</div>
      }
    >
      {params.then(({ number }) => (
        <OrderConfirmationPage number={number} />
      ))}
    </Suspense>
  );
}
