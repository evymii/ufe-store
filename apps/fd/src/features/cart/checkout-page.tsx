"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lock, Sparkles } from "lucide-react";
import { checkoutInputSchema, formatMoney, type OrderDto } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ordersApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/hooks/use-session";
import { toCartInput, useCart, useCartHydrated } from "./cart-store";
import { Totals, useQuote } from "./cart-page";

export const orderStorageKey = (number: string) => `ums-order:${number}`;

type Fields = {
  name: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  note: string;
};

const EMPTY: Fields = {
  name: "",
  email: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  region: "",
  postalCode: "",
  country: "",
  note: "",
};

/** Maps API / zod paths (e.g. `shippingAddress.line1`) onto form fields. */
const fieldFor = (path: string): keyof Fields | null => {
  const last = path.split(".").pop() ?? "";
  return last in EMPTY ? (last as keyof Fields) : null;
};

export function CheckoutPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const hydrated = useCartHydrated();
  const lines = useCart((s) => s.lines);
  const quote = useQuote();
  const { data: user } = useSession();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // One key per checkout attempt: a retried or double-clicked submit returns the same order.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  // Prefill from the session once, without overwriting what the buyer typed.
  const name = fields.name || (user?.name ?? "");
  const email = fields.email || (user?.email ?? "");

  const place = useMutation({
    mutationFn: ordersApi.checkout,
    onSuccess: (order: OrderDto) => {
      try {
        sessionStorage.setItem(orderStorageKey(order.number), JSON.stringify(order));
      } catch {
        /* storage unavailable — the confirmation page falls back to lookup */
      }
      useCart.getState().clear();
      router.replace(`/orders/${order.number}`);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        void qc.invalidateQueries({ queryKey: ["quote"] });
        setFormError(`${err.message}. Review your cart and try again.`);
      } else if (err instanceof ApiError && Array.isArray(err.details)) {
        const next: typeof errors = {};
        for (const d of err.details as { path?: string; message?: string }[]) {
          const f = d.path ? fieldFor(d.path) : null;
          if (f && d.message) next[f] ??= d.message;
        }
        setErrors(next);
        setFormError(Object.keys(next).length ? null : err.message);
      } else {
        setFormError((err as Error).message);
      }
    },
  });

  if (hydrated && !lines.length && !place.isSuccess)
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold">Your cart is empty</h1>
        <Link href="/shop" className={cn(buttonVariants(), "mt-6")}>
          Browse the shop
        </Link>
      </div>
    );

  const set =
    (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFields((f) => ({ ...f, [k]: e.target.value }));
      if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
    };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (place.isPending) return;
    setFormError(null);
    const input = {
      idempotencyKey,
      customer: { name, email, phone: fields.phone },
      shippingAddress: {
        line1: fields.line1,
        line2: fields.line2,
        city: fields.city,
        region: fields.region,
        postalCode: fields.postalCode,
        country: fields.country,
      },
      note: fields.note,
      items: toCartInput(lines),
    };
    const parsed = checkoutInputSchema.safeParse(input);
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const f = fieldFor(issue.path.join("."));
        if (f) next[f] ??= issue.message;
      }
      setErrors(next);
      if (!Object.keys(next).length)
        setFormError(parsed.error.issues[0]?.message ?? "Check your details");
      return;
    }
    setErrors({});
    place.mutate(parsed.data);
  };

  const q = quote.data && quote.data.lines.length === lines.length ? quote.data : undefined;

  const field = (
    k: keyof Fields,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`co-${k}`}>{label}</Label>
      <Input
        id={`co-${k}`}
        value={k === "name" ? name : k === "email" ? email : fields[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `co-${k}-err` : undefined}
        {...props}
      />
      {errors[k] && (
        <p id={`co-${k}-err`} className="text-xs text-red-600">
          {errors[k]}
        </p>
      )}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_360px]">
      <form onSubmit={submit} noValidate className="space-y-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Checkout</h1>
          <p className="mt-1 text-sm text-neutral-500">
            No account needed. We’ll use these details for your order only.
          </p>
        </div>

        <fieldset className="space-y-4">
          <legend className="mb-2 font-medium">Contact</legend>
          {field("name", "Full name", { autoComplete: "name", required: true, maxLength: 80 })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("email", "Email", { type: "email", autoComplete: "email", required: true })}
            {field("phone", "Phone (optional)", {
              type: "tel",
              autoComplete: "tel",
              maxLength: 30,
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="mb-2 font-medium">Shipping address</legend>
          {field("line1", "Street address", { autoComplete: "address-line1", required: true })}
          {field("line2", "Apartment, suite, etc. (optional)", { autoComplete: "address-line2" })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("city", "City", { autoComplete: "address-level2", required: true })}
            {field("region", "State / region (optional)", { autoComplete: "address-level1" })}
            {field("postalCode", "Postal code", { autoComplete: "postal-code", required: true })}
            {field("country", "Country", { autoComplete: "country-name", required: true })}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor="co-note">Order note (optional)</Label>
          <Textarea
            id="co-note"
            rows={3}
            maxLength={500}
            value={fields.note}
            onChange={set("note")}
          />
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {formError}{" "}
            <Link href="/cart" className="underline">
              Back to cart
            </Link>
          </div>
        )}

        <div className="space-y-2">
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full sm:w-auto"
            disabled={place.isPending || !q?.ok}
          >
            <Lock />{" "}
            {place.isPending
              ? "Placing order…"
              : `Place order${q ? ` · ${formatMoney(q.total, q.currency)}` : ""}`}
          </Button>
          <p className="text-xs text-neutral-500">
            No payment is taken online. The store will contact you to arrange payment and confirm
            your order.
          </p>
        </div>
      </form>

      <aside className="h-fit space-y-4 rounded-2xl border p-5 lg:sticky lg:top-24">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Your order</h2>
          <Link href="/cart" className="text-xs underline">
            Edit cart
          </Link>
        </div>
        <ul className="space-y-3">
          {lines.map((l, i) => (
            <li key={l.id} className="flex justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {l.quantity} × {l.name}
                </p>
                <p className="text-xs text-neutral-500">
                  Size {l.size}
                  {l.design && (
                    <span className="ml-1 inline-flex items-center gap-0.5 text-violet-700">
                      <Sparkles className="size-3" /> custom
                    </span>
                  )}
                </p>
                {q?.lines[i]?.problem && (
                  <p className="text-xs text-red-600">{q.lines[i]!.problem}</p>
                )}
              </div>
              <span className="shrink-0 tabular-nums">
                {formatMoney(q?.lines[i]?.lineTotal ?? l.unitPrice * l.quantity, l.currency)}
              </span>
            </li>
          ))}
        </ul>
        <div className="border-t pt-3">
          <Totals quote={q} loading={!q} />
        </div>
      </aside>
    </div>
  );
}
