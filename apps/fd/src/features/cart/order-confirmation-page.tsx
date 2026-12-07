"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, CheckCircle2, Copy, Landmark, MapPin, RotateCcw, Shirt } from "lucide-react";
import { formatMoney, type OrderDto, type OrderStatus } from "@ums/shared";
import { t } from "@/i18n";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { ordersApi, storeApi } from "@/lib/api/endpoints";
import { useCart } from "./cart-store";
import { orderStorageKey, placedOrderKey } from "./checkout-page";
import { groupOrderItems } from "./groups";

const O = t.order;

/** The happy path, in order. Cancelled / refunded orders leave it. */
const STEPS: OrderStatus[] = [
  "PENDING_PAYMENT",
  "PAID",
  "IN_REVIEW",
  "IN_PRODUCTION",
  "READY_FOR_PICKUP",
  "PICKED_UP",
];

const subscribeNever = () => () => {};
function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function OrderConfirmationPage({ number }: { number: string }) {
  // The order placed or tracked in this tab is kept in sessionStorage; anyone else looks it up.
  const stored = useSyncExternalStore(
    subscribeNever,
    () => readSession(orderStorageKey(number)),
    () => null,
  );
  const placed = useSyncExternalStore(
    subscribeNever,
    () => readSession(placedOrderKey),
    () => null,
  );
  const [looked, setLooked] = useState<OrderDto | null>(null);
  const order = looked ?? (stored ? (JSON.parse(stored) as OrderDto) : null);
  const justPlaced = !looked && placed === number;

  if (!order) return <Lookup number={number} onFound={setLooked} />;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-12 max-lg:space-y-5 max-lg:py-6 sm:px-6">
      <header className="space-y-3 text-center">
        {justPlaced && <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />}
        <h1 className="type-display-m">{justPlaced ? O.thanks : O.title(order.number)}</h1>
        <p className="type-body-m text-fg-secondary">
          {O.number}:{" "}
          <span className="font-mono font-semibold text-fg" data-testid="order-number">
            {order.number}
          </span>
        </p>
        {justPlaced && (
          <p className="type-body-s mx-auto max-w-md text-fg-secondary">{O.keepNumber}</p>
        )}
      </header>

      <Progress status={order.status} />

      <div className="grid gap-6 md:grid-cols-2">
        {order.status === "PENDING_PAYMENT" && <PaymentBox order={order} />}
        <PickupBox />
      </div>

      <Items order={order} />

      <div className="flex flex-wrap justify-center gap-2">
        <Reorder order={order} />
        <Link href={routes.shop()} className={buttonVariants({ variant: "ghost" })}>
          {O.continue}
        </Link>
      </div>
    </div>
  );
}

function Progress({ status }: { status: OrderStatus }) {
  if (!STEPS.includes(status))
    return (
      <p className="type-label-l mx-auto w-fit rounded-full bg-danger/10 px-4 py-2 text-danger">
        {O.status[status]}
      </p>
    );
  const current = STEPS.indexOf(status);
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label={O.progress}>
      {STEPS.map((s, i) => (
        <li
          key={s}
          aria-current={i === current ? "step" : undefined}
          className="flex flex-col items-center gap-2 text-center"
        >
          <span
            className={cn(
              "grid size-8 place-items-center rounded-full border-2",
              i < current && "border-brand bg-brand text-fg-inverse",
              i === current && "border-brand bg-brand-tint text-fg-brand",
              i > current && "border-line text-fg-tertiary",
            )}
          >
            {i < current ? (
              <Check className="size-4" />
            ) : (
              <span className="type-label-m">{i + 1}</span>
            )}
          </span>
          <span
            className={cn(
              "type-body-s",
              i === current ? "font-semibold text-fg" : "text-fg-secondary",
            )}
          >
            {O.status[s]}
          </span>
        </li>
      ))}
    </ol>
  );
}

function useSettings() {
  return useQuery({ queryKey: ["store-settings"], queryFn: storeApi.settings, staleTime: 60_000 });
}

function CopyRow({
  label,
  value,
  copyValue,
}: {
  label: string;
  value: string;
  copyValue?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="type-body-s text-fg-secondary">{label}</dt>
      <dd className="flex items-center gap-1">
        <span className="type-label-l font-mono tabular-nums">{value}</span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={O.copy(label)}
          onClick={() => {
            void navigator.clipboard?.writeText(copyValue ?? value).then(() => {
              setDone(true);
              toast.success(O.copied);
              setTimeout(() => setDone(false), 1500);
            });
          }}
        >
          {done ? <Check /> : <Copy />}
        </Button>
      </dd>
    </div>
  );
}

function PaymentBox({ order }: { order: OrderDto }) {
  const s = useSettings().data;
  const configured = !!s?.bankAccountNumber;
  return (
    <section className="space-y-3 rounded-2xl border border-brand/30 bg-brand-tint/40 p-5">
      <h2 className="type-heading-s flex items-center gap-2">
        <Landmark className="size-5" /> {O.payTitle}
      </h2>
      {configured ? (
        <>
          <dl className="divide-y divide-line">
            {s.bankName && (
              <div className="flex justify-between gap-3 py-2">
                <dt className="type-body-s text-fg-secondary">{O.bank}</dt>
                <dd className="type-label-m">{s.bankName}</dd>
              </div>
            )}
            {s.bankAccountName && (
              <div className="flex justify-between gap-3 py-2">
                <dt className="type-body-s text-fg-secondary">{O.accountName}</dt>
                <dd className="type-label-m text-right">{s.bankAccountName}</dd>
              </div>
            )}
            <CopyRow label={O.accountNumber} value={s.bankAccountNumber} />
            <CopyRow label={O.reference} value={order.number} />
            <CopyRow
              label={O.amount}
              value={formatMoney(order.total, order.currency)}
              copyValue={String(Math.round(order.total / 100))}
            />
          </dl>
          {s.paymentNote && <p className="type-body-s text-fg-secondary">{s.paymentNote}</p>}
        </>
      ) : (
        <p className="type-body-s text-fg-secondary">{O.payPending}</p>
      )}
    </section>
  );
}

function PickupBox() {
  const s = useSettings().data;
  return (
    <section className="space-y-2 rounded-2xl border border-line bg-surface p-5">
      <h2 className="type-heading-s flex items-center gap-2">
        <MapPin className="size-5" /> {O.pickupTitle}
      </h2>
      <p className="type-body-m">{s?.pickupLocation || O.pickupDefault}</p>
      {s?.pickupHours && <p className="type-body-s text-fg-secondary">{s.pickupHours}</p>}
      {s?.contactPhone && (
        <p className="type-body-s text-fg-secondary">{O.contactPhone(s.contactPhone)}</p>
      )}
    </section>
  );
}

function Items({ order }: { order: OrderDto }) {
  const m = (v: number) => formatMoney(v, order.currency);
  return (
    <section className="rounded-2xl border border-line bg-surface">
      <h2 className="type-heading-s border-b border-line px-5 py-4">{O.items}</h2>
      <ul className="divide-y divide-line">
        {groupOrderItems(order.items).map((g) => {
          const first = g.lines[0]!.line;
          const total = g.lines.reduce((sum, { line }) => sum + line.lineTotal, 0);
          return (
            <li key={g.key} className="flex gap-4 px-5 py-4">
              <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-canvas">
                {first.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={first.imageUrl} alt="" className="size-full object-cover" />
                ) : (
                  <Shirt className="size-5 text-fg-tertiary" aria-hidden />
                )}
              </div>
              <div className="type-body-s min-w-0 flex-1">
                <p className="type-label-l truncate">{first.name}</p>
                {g.designed && (
                  <p className="text-fg-brand">
                    {first.design?.name
                      ? t.cart.designNamed(first.design.name)
                      : t.cart.customDesign}
                  </p>
                )}
                <p className="text-fg-secondary">
                  {g.lines.map(({ line }) => `${line.size} × ${line.quantity}`).join(" · ")}
                </p>
              </div>
              <span className="type-label-l shrink-0 tabular-nums">{m(total)}</span>
            </li>
          );
        })}
      </ul>
      <dl className="type-body-m space-y-1 border-t border-line px-5 py-4">
        <div className="flex justify-between text-fg-secondary">
          <dt>{t.cart.subtotal}</dt>
          <dd className="tabular-nums">{m(order.subtotal)}</dd>
        </div>
        {order.tax > 0 && (
          <div className="flex justify-between text-fg-secondary">
            <dt>{t.cart.tax}</dt>
            <dd className="tabular-nums">{m(order.tax)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="type-label-l">{t.cart.total}</dt>
          <dd className="type-heading-m tabular-nums">{m(order.total)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** Puts the same items (designs included) back in the cart; the server re-validates them. */
function Reorder({ order }: { order: OrderDto }) {
  const router = useRouter();
  const again = () => {
    const ok = useCart.getState().addMany(
      groupOrderItems(order.items).flatMap((g) => {
        const groupId = crypto.randomUUID();
        return g.lines.map(({ line }) => ({
          productId: line.productId,
          variantId: line.variantId,
          slug: line.slug,
          name: line.name,
          size: line.size,
          imageUrl: line.imageUrl,
          unitPrice: line.unitPrice,
          currency: order.currency,
          quantity: line.quantity,
          design: line.designDocument ?? undefined,
          designName: line.design?.name ?? undefined,
          groupId: line.designDocument ? groupId : undefined,
        }));
      }),
    );
    if (!ok) return toast.error(O.reorderFull);
    toast.success(O.reordered);
    router.push(routes.cart());
  };
  return (
    <Button variant="outline" onClick={again}>
      <RotateCcw /> {O.reorder}
    </Button>
  );
}

function Lookup({ number, onFound }: { number: string; onFound: (o: OrderDto) => void }) {
  const [proof, setProof] = useState("");
  const find = useMutation({
    mutationFn: () => {
      const v = proof.trim();
      return ordersApi.lookup(number, v.includes("@") ? { email: v } : { phone: v });
    },
    onSuccess: onFound,
  });
  return (
    <div className="mx-auto max-w-sm px-4 py-24">
      <h1 className="type-heading-m">{O.lookupTitle}</h1>
      <p className="type-body-s mt-1 text-fg-secondary">
        <span className="font-mono">{number}</span> · {O.lookupBody}
      </p>
      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (proof.trim()) find.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="lookup-proof" className="type-label-m">
            {O.proof}
          </Label>
          <Input
            id="lookup-proof"
            required
            autoComplete="tel"
            value={proof}
            onChange={(e) => setProof(e.target.value)}
          />
        </div>
        {find.isError && <p className="type-body-s text-danger">{O.notFound}</p>}
        <Button type="submit" className="w-full" disabled={find.isPending}>
          {find.isPending ? t.common.loading : O.find}
        </Button>
      </form>
    </div>
  );
}
