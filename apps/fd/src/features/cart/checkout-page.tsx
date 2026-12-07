"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Landmark, Lock, MapPin, Shirt } from "lucide-react";
import { checkoutInputSchema, formatMoney, type OrderDto } from "@ums/shared";
import { t } from "@/i18n";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { ordersApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/hooks/use-session";
import { toCartInput, useCart, useCartHydrated } from "./cart-store";
import { Totals, useQuote } from "./cart-page";
import { groupCartLines } from "./groups";

const K = t.checkout;

export const orderStorageKey = (number: string) => `ums-order:${number}`;
/** Set only by checkout, so the confirmation thanks the buyer once (not on later lookups). */
export const placedOrderKey = "ums-order-placed";

/** Contact details the buyer chose to keep on this device for the next order. */
const CONTACT_KEY = "ums-contact";

type Fields = { name: string; phone: string; email: string; department: string; note: string };
const EMPTY: Fields = { name: "", phone: "", email: "", department: "", note: "" };
type Remembered = Omit<Fields, "note">;

const subscribeNever = () => () => {};
function readRemembered(): string | null {
  try {
    return localStorage.getItem(CONTACT_KEY);
  } catch {
    return null;
  }
}
function remember(c: Remembered | null) {
  try {
    if (c) localStorage.setItem(CONTACT_KEY, JSON.stringify(c));
    else localStorage.removeItem(CONTACT_KEY);
  } catch {
    /* storage unavailable: nothing to remember */
  }
}

/** Maps API / zod paths (e.g. `customer.phone`) onto form fields. */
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
  const stored = useSyncExternalStore(subscribeNever, readRemembered, () => null);
  const saved: Partial<Remembered> = stored ? (JSON.parse(stored) as Remembered) : {};
  const [typed, setTyped] = useState<Partial<Fields>>({});
  const [keep, setKeep] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // One key per checkout attempt: a retried or double-clicked submit returns the same order.
  // Made on the first submit, not while rendering: the page is prerendered (Cache Components).
  const idempotencyKey = useRef<string | null>(null);

  // What the buyer typed wins, then the remembered contact, then the signed-in account.
  const fields: Fields = {
    name: typed.name ?? saved.name ?? user?.name ?? "",
    phone: typed.phone ?? saved.phone ?? "",
    email: typed.email ?? saved.email ?? user?.email ?? "",
    department: typed.department ?? saved.department ?? "",
    note: typed.note ?? "",
  };

  const place = useMutation({
    mutationFn: ordersApi.checkout,
    onSuccess: (order: OrderDto) => {
      remember(
        keep
          ? {
              name: fields.name,
              phone: fields.phone,
              email: fields.email,
              department: fields.department,
            }
          : null,
      );
      try {
        sessionStorage.setItem(orderStorageKey(order.number), JSON.stringify(order));
        sessionStorage.setItem(placedOrderKey, order.number);
      } catch {
        /* storage unavailable — the confirmation page falls back to lookup */
      }
      useCart.getState().clear();
      router.replace(routes.order(order.number));
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        void qc.invalidateQueries({ queryKey: ["quote"] });
        setFormError(K.changed(err.message));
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
      <div className="mx-auto max-w-xl px-4 py-24 text-center max-lg:py-12">
        <h1 className="type-heading-m">{t.cart.empty}</h1>
        <Link href={routes.shop()} className={cn(buttonVariants(), "mt-6")}>
          {t.cart.browse}
        </Link>
      </div>
    );

  const set =
    (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setTyped((f) => ({ ...f, [k]: e.target.value }));
      if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
    };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (place.isPending) return;
    setFormError(null);
    idempotencyKey.current ??= crypto.randomUUID();
    const parsed = checkoutInputSchema.safeParse({
      idempotencyKey: idempotencyKey.current,
      customer: {
        name: fields.name,
        email: fields.email,
        phone: fields.phone,
        department: fields.department,
      },
      note: fields.note,
      items: toCartInput(lines),
    });
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const f = fieldFor(issue.path.join("."));
        if (f) next[f] ??= issue.message;
      }
      setErrors(next);
      if (!Object.keys(next).length)
        setFormError(parsed.error.issues[0]?.message ?? K.checkDetails);
      return;
    }
    setErrors({});
    place.mutate(parsed.data);
  };

  const q = quote.data && quote.data.lines.length === lines.length ? quote.data : undefined;

  const field = (
    k: Exclude<keyof Fields, "note">,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
    hint?: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`co-${k}`} className="type-label-m">
        {label}
      </Label>
      <Input
        id={`co-${k}`}
        value={fields[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `co-${k}-err` : hint ? `co-${k}-hint` : undefined}
        {...props}
        className={cn("max-lg:h-11", props.className)}
      />
      {errors[k] ? (
        <p id={`co-${k}-err`} className="type-body-s text-danger">
          {errors[k]}
        </p>
      ) : (
        hint && (
          <p id={`co-${k}-hint`} className="type-body-s text-fg-tertiary">
            {hint}
          </p>
        )
      )}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 max-lg:gap-5 max-lg:py-5 sm:px-6 lg:grid-cols-[1fr_380px]">
      <form onSubmit={submit} noValidate className="space-y-8 max-lg:space-y-5">
        <div className="space-y-2 max-lg:space-y-1">
          <h1 className="type-display-m">{K.title}</h1>
          <p className="type-body-m text-fg-secondary">{K.lead}</p>
        </div>

        <fieldset className="space-y-4 max-lg:space-y-3">
          <legend className="type-heading-s mb-3 max-lg:mb-2">{K.contact}</legend>
          {field("name", K.name, { autoComplete: "name", required: true, maxLength: 80 })}
          <div className="grid gap-4 max-lg:gap-3 sm:grid-cols-2">
            {field(
              "phone",
              K.phone,
              { type: "tel", autoComplete: "tel", inputMode: "tel", required: true, maxLength: 30 },
              K.phoneHint,
            )}
            {field("email", K.email, { type: "email", autoComplete: "email", required: true })}
          </div>
          {field("department", K.department, { maxLength: 120 }, K.departmentHint)}
          <div className="space-y-1.5">
            <Label htmlFor="co-note" className="type-label-m">
              {K.note}
            </Label>
            <Textarea
              id="co-note"
              rows={3}
              maxLength={500}
              value={fields.note}
              onChange={set("note")}
            />
          </div>
          <label className="type-body-s flex items-center gap-2.5 text-fg-secondary">
            <Checkbox checked={keep} onCheckedChange={(v) => setKeep(v === true)} />
            {K.remember}
          </label>
        </fieldset>

        <section className="space-y-2 rounded-2xl bg-canvas p-5 max-lg:rounded-xl max-lg:p-4">
          <h2 className="type-heading-s flex items-center gap-2">
            <Landmark className="size-5" /> {K.payment}
          </h2>
          <p className="type-body-s text-fg-secondary">{K.paymentBody}</p>
          <p className="type-body-s flex items-start gap-2 text-fg-secondary">
            <MapPin className="mt-0.5 size-4 shrink-0" /> {t.cart.pickup}
          </p>
        </section>

        {formError && (
          <div
            role="alert"
            className="type-body-s rounded-xl border border-danger/30 bg-danger/5 p-3 text-danger"
          >
            {formError}{" "}
            <Link href={routes.cart()} className="underline">
              {K.backToCart}
            </Link>
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full sm:w-auto"
          disabled={place.isPending || !q?.ok}
        >
          <Lock />
          {place.isPending ? K.placing : K.place(q ? formatMoney(q.total, q.currency) : "…")}
        </Button>
      </form>

      <aside className="h-fit space-y-4 rounded-2xl border border-line bg-surface p-6 max-lg:space-y-3 max-lg:rounded-xl max-lg:p-4 lg:sticky lg:top-24">
        <div className="flex items-center justify-between">
          <h2 className="type-heading-s">{K.yourOrder}</h2>
          <Link href={routes.cart()} className="type-body-s text-fg-brand underline">
            {K.editCart}
          </Link>
        </div>
        <ul className="space-y-4 max-lg:space-y-3">
          {groupCartLines(lines).map((g) => {
            const first = g.lines[0]!.line;
            const src = first.previewUrl ?? first.imageUrl;
            return (
              <li key={g.key} className="flex gap-3">
                <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-canvas">
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" className="size-full object-cover" />
                  ) : (
                    <Shirt className="size-5 text-fg-tertiary" aria-hidden />
                  )}
                </div>
                <div className="type-body-s min-w-0 flex-1">
                  <p className="type-label-m truncate">{first.name}</p>
                  {g.designed && (
                    <p className="truncate text-fg-brand">
                      {first.designName
                        ? t.cart.designNamed(first.designName)
                        : t.cart.customDesign}
                    </p>
                  )}
                  <p className="text-fg-secondary">
                    {g.lines.map(({ line }) => `${line.size} × ${line.quantity}`).join(" · ")}
                  </p>
                  {g.lines.map(({ line, index }) =>
                    q?.lines[index]?.problem ? (
                      <p key={line.id} className="text-danger">
                        {line.size}: {q.lines[index]!.problem}
                      </p>
                    ) : null,
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-line pt-3">
          <Totals quote={q} loading={!q} />
        </div>
      </aside>
    </div>
  );
}
