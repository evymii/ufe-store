"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Sparkles } from "lucide-react";
import { formatMoney, ORDER_STATUS_LABELS, type OrderDto } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ordersApi } from "@/lib/api/endpoints";
import { orderStorageKey } from "./checkout-page";

function readStored(number: string): string | null {
  try {
    return sessionStorage.getItem(orderStorageKey(number));
  } catch {
    return null;
  }
}

export function OrderConfirmationPage({ number }: { number: string }) {
  // The order placed in this tab is kept in sessionStorage; anyone else looks it up by email.
  const stored = useSyncExternalStore(
    () => () => {},
    () => readStored(number),
    () => null,
  );
  const [looked, setLooked] = useState<OrderDto | null>(null);
  const order = looked ?? (stored ? (JSON.parse(stored) as OrderDto) : null);
  const justPlaced = !looked && !!stored;

  if (!order) return <Lookup number={number} onFound={setLooked} />;

  const m = (v: number) => formatMoney(v, order.currency);
  const a = order.shippingAddress;
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
      <div className="space-y-2 text-center">
        {justPlaced && <CheckCircle2 className="mx-auto size-10 text-emerald-600" />}
        <h1 className="text-3xl font-semibold tracking-tight">
          {justPlaced ? "Thank you — your order is in" : `Order ${order.number}`}
        </h1>
        <p className="text-sm text-neutral-500">
          Order <span className="font-mono font-medium text-neutral-900">{order.number}</span> ·{" "}
          {ORDER_STATUS_LABELS[order.status]}
        </p>
        {justPlaced && (
          <p className="mx-auto max-w-md text-sm text-neutral-600">
            Keep your order number. The store will contact you at {order.email} to arrange payment.
            You can check this order any time with your number and email.
          </p>
        )}
      </div>

      <ul className="divide-y rounded-2xl border">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-4 p-4 text-sm">
            <div>
              <p className="font-medium">
                {i.quantity} × {i.name}
              </p>
              <p className="text-neutral-500">Size {i.size}</p>
              {i.design && (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-violet-700">
                  <Sparkles className="size-3" /> Custom design
                  {i.design.name ? ` · ${i.design.name}` : ""}
                </p>
              )}
            </div>
            <span className="tabular-nums">{m(i.lineTotal)}</span>
          </li>
        ))}
        <li className="space-y-1 p-4 text-sm">
          <div className="flex justify-between text-neutral-500">
            <span>Subtotal</span>
            <span className="tabular-nums">{m(order.subtotal)}</span>
          </div>
          <div className="flex justify-between text-neutral-500">
            <span>Shipping</span>
            <span className="tabular-nums">{order.shipping ? m(order.shipping) : "Free"}</span>
          </div>
          <div className="flex justify-between pt-1 text-base font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{m(order.total)}</span>
          </div>
        </li>
      </ul>

      <div className="grid gap-6 text-sm sm:grid-cols-2">
        <div>
          <h2 className="mb-1 font-medium">Contact</h2>
          <p>{order.customerName}</p>
          <p className="text-neutral-600">{order.email}</p>
          {order.phone && <p className="text-neutral-600">{order.phone}</p>}
        </div>
        <div>
          <h2 className="mb-1 font-medium">Shipping to</h2>
          <address className="text-neutral-600 not-italic">
            {a.line1}
            {a.line2 && <br />}
            {a.line2}
            <br />
            {a.city}
            {a.region ? `, ${a.region}` : ""} {a.postalCode}
            <br />
            {a.country}
          </address>
        </div>
      </div>

      <div className="text-center">
        <Link href="/shop" className={buttonVariants({ variant: "outline" })}>
          Continue shopping
        </Link>
      </div>
    </div>
  );
}

function Lookup({ number, onFound }: { number: string; onFound: (o: OrderDto) => void }) {
  const [email, setEmail] = useState("");
  const find = useMutation({
    mutationFn: () => ordersApi.lookup(number, { email: email.trim() }),
    onSuccess: onFound,
  });
  return (
    <div className="mx-auto max-w-sm px-4 py-24">
      <h1 className="text-2xl font-semibold">Find your order</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Enter the email used for order <span className="font-mono">{number}</span>.
      </p>
      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim()) find.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="lookup-email">Email</Label>
          <Input
            id="lookup-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {find.isError && (
          <p className="text-sm text-red-600">
            We couldn’t find an order with that number and email.
          </p>
        )}
        <Button type="submit" className={cn("w-full")} disabled={find.isPending}>
          {find.isPending ? "Looking…" : "View order"}
        </Button>
      </form>
    </div>
  );
}
