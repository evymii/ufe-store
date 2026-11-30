"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Minus, Plus, ShoppingBag, Sparkles, Trash2 } from "lucide-react";
import { formatMoney, MAX_LINE_QUANTITY, type QuoteDto } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ordersApi } from "@/lib/api/endpoints";
import { toCartInput, useCart, useCartHydrated, type CartLine } from "./cart-store";

/** Server-priced quote for the current cart; refetches whenever the cart changes. */
export function useQuote() {
  const lines = useCart((s) => s.lines);
  const hydrated = useCartHydrated();
  const input = toCartInput(lines);
  return useQuery({
    queryKey: ["quote", input],
    queryFn: () => ordersApi.quote(input),
    enabled: hydrated && lines.length > 0,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });
}

export function CartPage() {
  const hydrated = useCartHydrated();
  const lines = useCart((s) => s.lines);
  const quote = useQuote();

  if (!hydrated)
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-10 sm:px-6">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-28 w-full" />
      </div>
    );

  if (!lines.length)
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <ShoppingBag className="mx-auto size-10 text-neutral-300" />
        <h1 className="mt-4 text-2xl font-semibold">Your cart is empty</h1>
        <p className="mt-2 text-sm text-neutral-500">
          Pick a garment, customise it in 3D, and add it here.
        </p>
        <Link href="/shop" className={cn(buttonVariants(), "mt-6")}>
          Browse the shop
        </Link>
      </div>
    );

  const q = quote.data;
  // Only trust a quote that matches the current number of lines.
  const fresh = q && q.lines.length === lines.length ? q : undefined;

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_340px]">
      <div>
        <h1 className="mb-6 text-3xl font-semibold tracking-tight">Cart</h1>
        <ul className="divide-y rounded-2xl border">
          {lines.map((line, i) => (
            <CartRow key={line.id} line={line} quoteLine={fresh?.lines[i]} />
          ))}
        </ul>
        {quote.isError && (
          <p className="mt-4 text-sm text-red-600">
            Couldn’t check prices and stock right now.{" "}
            <button className="underline" onClick={() => quote.refetch()}>
              Try again
            </button>
          </p>
        )}
      </div>
      <aside className="h-fit space-y-4 rounded-2xl border p-5 lg:sticky lg:top-24">
        <h2 className="font-medium">Summary</h2>
        <Totals quote={fresh} loading={!fresh} />
        <Link
          href="/checkout"
          aria-disabled={!fresh?.ok}
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-11 w-full",
            !fresh?.ok && "pointer-events-none opacity-50",
          )}
        >
          Checkout
        </Link>
        {fresh && !fresh.ok && (
          <p className="text-xs text-red-600">Fix the highlighted items to continue.</p>
        )}
        <p className="text-xs text-neutral-500">
          No account needed — you’ll enter your details next.
        </p>
      </aside>
    </div>
  );
}

function CartRow({ line, quoteLine }: { line: CartLine; quoteLine?: QuoteDto["lines"][number] }) {
  const { setQuantity, remove } = useCart.getState();
  const max = Math.max(1, Math.min(MAX_LINE_QUANTITY, quoteLine?.available ?? MAX_LINE_QUANTITY));
  const unit = quoteLine?.unitPrice ?? line.unitPrice;
  return (
    <li className="flex gap-4 p-4">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#efeeea]">
        {line.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={line.imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <span className="text-sm font-semibold text-neutral-400">NU</span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link href={`/products/${line.slug}`} className="font-medium hover:underline">
              {line.name}
            </Link>
            <p className="text-sm text-neutral-500">Size {line.size}</p>
            {line.design && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-violet-700">
                <Sparkles className="size-3" /> Custom design
                {line.designName ? ` · ${line.designName}` : ""}
              </p>
            )}
          </div>
          <p className="shrink-0 text-sm font-medium tabular-nums">
            {formatMoney(unit * line.quantity, line.currency)}
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <div className="flex items-center rounded-lg border">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Decrease quantity"
              disabled={line.quantity <= 1}
              onClick={() => setQuantity(line.id, line.quantity - 1)}
            >
              <Minus />
            </Button>
            <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">
              {line.quantity}
            </span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Increase quantity"
              disabled={line.quantity >= max}
              onClick={() => setQuantity(line.id, line.quantity + 1)}
            >
              <Plus />
            </Button>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="text-neutral-500"
            onClick={() => remove(line.id)}
          >
            <Trash2 /> Remove
          </Button>
        </div>
        {quoteLine?.problem && (
          <p className="flex items-center gap-1.5 text-xs text-red-600">
            <AlertCircle className="size-3.5" /> {quoteLine.problem}
          </p>
        )}
      </div>
    </li>
  );
}

export function Totals({ quote, loading }: { quote?: QuoteDto; loading?: boolean }) {
  if (loading || !quote)
    return (
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-6 w-full" />
      </div>
    );
  const m = (v: number) => formatMoney(v, quote.currency);
  return (
    <dl className="space-y-1.5 text-sm">
      <div className="flex justify-between">
        <dt className="text-neutral-500">Subtotal</dt>
        <dd className="tabular-nums">{m(quote.subtotal)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-neutral-500">Shipping</dt>
        <dd className="tabular-nums">{quote.shipping ? m(quote.shipping) : "Free"}</dd>
      </div>
      {quote.tax > 0 && (
        <div className="flex justify-between">
          <dt className="text-neutral-500">Tax</dt>
          <dd className="tabular-nums">{m(quote.tax)}</dd>
        </div>
      )}
      <div className="flex justify-between border-t pt-2 text-base font-semibold">
        <dt>Total</dt>
        <dd className="tabular-nums">{m(quote.total)}</dd>
      </div>
    </dl>
  );
}
