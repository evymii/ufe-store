"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, MapPin, Shirt, ShoppingBag, Trash2 } from "lucide-react";
import { formatMoney, MAX_LINE_QUANTITY, type QuoteDto } from "@ums/shared";
import { t } from "@/i18n";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/stepper";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { ordersApi } from "@/lib/api/endpoints";
import { toCartInput, useCart, useCartHydrated, type CartLine } from "./cart-store";
import { groupCartLines, type LineGroup } from "./groups";

const C = t.cart;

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
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-10 sm:px-6">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-40 w-full" />
      </div>
    );

  if (!lines.length)
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center max-lg:py-12">
        <ShoppingBag className="mx-auto size-10 text-fg-tertiary" aria-hidden />
        <h1 className="type-heading-m mt-4">{C.empty}</h1>
        <p className="type-body-m mt-2 text-fg-secondary">{C.emptyBody}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href={routes.studio()} className={buttonVariants()}>
            {t.common.startDesign}
          </Link>
          <Link href={routes.shop()} className={buttonVariants({ variant: "outline" })}>
            {C.browse}
          </Link>
        </div>
      </div>
    );

  // Quote lines follow cart order; ignore a stale quote while the cart is changing.
  const q = quote.data && quote.data.lines.length === lines.length ? quote.data : undefined;
  const pieces = lines.reduce((n, l) => n + l.quantity, 0);

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 max-lg:gap-5 max-lg:py-5 sm:px-6 lg:grid-cols-[1fr_360px]">
      <section className="space-y-6 max-lg:space-y-4">
        <h1 className="type-display-m">
          {C.title} <span className="text-fg-tertiary">· {C.pieces(pieces)}</span>
        </h1>
        <ul className="space-y-4 max-lg:space-y-3">
          {groupCartLines(lines).map((g) => (
            <CartGroup key={g.key} group={g} quote={q} />
          ))}
        </ul>
      </section>

      <aside className="h-fit space-y-5 rounded-2xl border border-line bg-surface p-6 max-lg:space-y-3 max-lg:rounded-xl max-lg:p-4 lg:sticky lg:top-24">
        <h2 className="type-heading-s">{C.summary}</h2>
        <Totals quote={q} loading={!q} />
        <p className="type-body-s flex items-start gap-2 text-fg-secondary">
          <MapPin className="mt-0.5 size-4 shrink-0" /> {C.pickup}
        </p>
        {q && !q.ok && <p className="type-body-s text-danger">{C.fixFirst}</p>}
        <Link
          href={routes.checkout()}
          aria-disabled={!q?.ok}
          className={cn(
            buttonVariants({ size: "lg" }),
            "w-full",
            !q?.ok && "pointer-events-none opacity-50",
          )}
        >
          {C.checkout}
        </Link>
      </aside>
    </div>
  );
}

function Thumb({ line }: { line: CartLine }) {
  const src = line.previewUrl ?? line.imageUrl;
  return (
    <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-canvas max-lg:size-18 max-lg:rounded-lg">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <Shirt className="size-8 text-fg-tertiary" aria-hidden />
      )}
    </div>
  );
}

function CartGroup({ group, quote }: { group: LineGroup<CartLine>; quote?: QuoteDto }) {
  const first = group.lines[0]!.line;
  const total = group.lines.reduce(
    (sum, { line, index }) =>
      sum + (quote?.lines[index]?.lineTotal ?? line.unitPrice * line.quantity),
    0,
  );
  return (
    <li className="rounded-2xl border border-line bg-surface p-4 max-lg:rounded-xl max-lg:p-3 sm:p-5">
      <div className="flex gap-4 max-lg:gap-3">
        <Thumb line={first} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link
                href={routes.product(first.slug)}
                className="type-label-l block truncate hover:underline max-lg:line-clamp-2 max-lg:whitespace-normal"
              >
                {first.name}
              </Link>
              {group.designed && (
                <p className="type-body-s text-fg-brand">
                  {first.designName ? C.designNamed(first.designName) : C.customDesign}
                </p>
              )}
            </div>
            <p className="type-label-l shrink-0 tabular-nums">
              {formatMoney(total, first.currency)}
            </p>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {group.lines.map(({ line, index }) => (
              <CartRow key={line.id} line={line} quoteLine={quote?.lines[index]} />
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

function CartRow({ line, quoteLine }: { line: CartLine; quoteLine?: QuoteDto["lines"][number] }) {
  const { setQuantity, remove } = useCart.getState();
  const max = Math.max(1, Math.min(MAX_LINE_QUANTITY, quoteLine?.available ?? MAX_LINE_QUANTITY));
  const unit = quoteLine?.unitPrice ?? line.unitPrice;
  return (
    <li className="space-y-1 py-2.5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="type-body-m min-w-20">{C.size(line.size)}</span>
        <Stepper
          className="w-36"
          value={line.quantity}
          min={1}
          max={max}
          step={1}
          editable
          format={() => C.quantity(line.size)}
          onChange={(n) => setQuantity(line.id, n)}
          decreaseLabel={t.editor.inspector.decrease(C.quantity(line.size))}
          increaseLabel={t.editor.inspector.increase(C.quantity(line.size))}
        />
        <span className="type-body-s ml-auto text-fg-secondary tabular-nums">
          {formatMoney(unit * line.quantity, line.currency)}
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={C.removeLine(line.name, line.size)}
          onClick={() => remove(line.id)}
        >
          <Trash2 />
        </Button>
      </div>
      {quoteLine?.problem && (
        <p className="type-body-s flex items-center gap-1.5 text-danger">
          <AlertCircle className="size-4 shrink-0" /> {quoteLine.problem}
        </p>
      )}
    </li>
  );
}

export function Totals({ quote, loading }: { quote?: QuoteDto; loading?: boolean }) {
  if (loading || !quote)
    return (
      <div className="space-y-2" aria-label={C.checking}>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-6 w-full" />
      </div>
    );
  const m = (v: number) => formatMoney(v, quote.currency);
  return (
    <dl className="type-body-m space-y-1.5">
      <div className="flex justify-between">
        <dt className="text-fg-secondary">{C.subtotal}</dt>
        <dd className="tabular-nums">{m(quote.subtotal)}</dd>
      </div>
      {quote.tax > 0 && (
        <div className="flex justify-between">
          <dt className="text-fg-secondary">{C.tax}</dt>
          <dd className="tabular-nums">{m(quote.tax)}</dd>
        </div>
      )}
      <div className="flex justify-between border-t border-line pt-2">
        <dt className="type-label-l">{C.total}</dt>
        <dd className="type-heading-m tabular-nums" data-testid="cart-total">
          {m(quote.total)}
        </dd>
      </div>
    </dl>
  );
}
