"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Image as ImageIcon, Type } from "lucide-react";
import {
  formatMoney,
  MAX_LINE_QUANTITY,
  validateDesignAgainstConfig,
  type CameraView,
} from "@ums/shared";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/stepper";
import { routes } from "@/lib/routes";
import { storeApi } from "@/lib/api/endpoints";
import { useCart } from "@/features/cart/cart-store";
import { useEditorStore } from "./state/editor-store";
import { captureViews, type ViewSnapshots } from "./components/snapshot-capture";

const O = t.editor.order;
const VIEWS: CameraView[] = ["front", "back", "left", "right"];

/**
 * "Сагсанд нэмэх": first a review of the design from every side with what will be printed (and
 * anything to fix), then quantities for every size at once — a club or department orders a full
 * size run of one design in one go. Each size becomes its own cart line; the lines share a group.
 */
export function OrderSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [step, setStep] = useState<"review" | "sizes">("review");
  const [shots, setShots] = useState<ViewSnapshots | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});

  // Capture once per opening, after the selection outline and placement overlays are gone.
  useEffect(() => {
    if (!open) return;
    const s = useEditorStore.getState();
    s.cancelInteraction();
    s.select(null);
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => setShots(captureViews(VIEWS)));
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setStep("review");
      setShots(null);
      setQty({});
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        {step === "review" ? (
          <Review shots={shots} onEdit={() => close(false)} onNext={() => setStep("sizes")} />
        ) : (
          <Sizes
            qty={qty}
            setQty={setQty}
            onBack={() => setStep("review")}
            onDone={() => close(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Review({
  shots,
  onEdit,
  onNext,
}: {
  shots: ViewSnapshots | null;
  onEdit: () => void;
  onNext: () => void;
}) {
  const config = useEditorStore((s) => s.config)!;
  const doc = useEditorStore((s) => s.doc)!;
  const issues = useMemo(() => validateDesignAgainstConfig(doc, config), [doc, config]);
  const region = (id: string) => config.regions.find((r) => r.id === id)?.label ?? "";
  const printed = doc.elements.filter((e) => !e.hidden);
  const noShots = shots !== null && Object.keys(shots).length === 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{O.reviewTitle}</DialogTitle>
        <DialogDescription>{O.reviewLead}</DialogDescription>
      </DialogHeader>

      {noShots ? (
        <p className="type-body-s rounded-xl bg-canvas p-4 text-fg-secondary">{O.noPreview}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={t.editor.views.label}>
          {VIEWS.map((v) => (
            <li key={v} className="space-y-1.5">
              {shots?.[v] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={shots[v]}
                  alt={t.editor.views[v]}
                  className="aspect-square w-full rounded-xl bg-canvas object-cover"
                  data-testid={`review-${v}`}
                />
              ) : (
                <Skeleton className="aspect-square w-full rounded-xl" />
              )}
              <p className="type-body-s text-center text-fg-secondary">{t.editor.views[v]}</p>
            </li>
          ))}
        </ul>
      )}

      <section className="space-y-2">
        <h3 className="type-label-s text-fg-tertiary">{O.printed}</h3>
        {printed.length === 0 ? (
          <p className="type-body-s text-fg-secondary">{O.noPrints}</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {printed.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-fg-secondary">
                  {e.type === "logo" ? (
                    <ImageIcon className="size-4" />
                  ) : (
                    <Type className="size-4" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="type-label-m block truncate">
                    {e.type === "logo"
                      ? (config.logos.find((l) => l.id === e.logoId)?.name ?? t.editor.layers.logo)
                      : `“${e.text.replace(/\n/g, " ")}”`}
                  </span>
                  <span className="type-body-s block text-fg-secondary">
                    {e.type === "logo"
                      ? O.logoLine(region(e.regionId), e.widthCm)
                      : O.textLine(
                          region(e.regionId),
                          config.fonts.find((f) => f.id === e.fontId)?.displayName ?? "",
                          e.sizeCm,
                        )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {issues.length > 0 && (
        <section className="space-y-1 rounded-xl bg-danger/5 p-4" role="alert">
          <h3 className="type-label-m flex items-center gap-2 text-danger">
            <AlertTriangle className="size-4" /> {O.issuesTitle}
          </h3>
          <ul className="type-body-s list-disc pl-5 text-fg">
            {[...new Set(issues.map((i) => i.message))].map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </section>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onEdit}>
          {O.edit}
        </Button>
        <Button onClick={onNext} disabled={issues.length > 0}>
          {O.next}
        </Button>
      </DialogFooter>
    </>
  );
}

function Sizes({
  qty,
  setQty,
  onBack,
  onDone,
}: {
  qty: Record<string, number>;
  setQty: (q: Record<string, number>) => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const config = useEditorStore((s) => s.config)!;
  const product = useQuery({
    queryKey: ["product", config.productSlug],
    queryFn: () => storeApi.product(config.productSlug),
  });
  const p = product.data;
  const total = Object.values(qty).reduce((a, b) => a + b, 0);
  const amount =
    p?.variants.reduce((sum, v) => sum + (p.basePrice + v.priceDelta) * (qty[v.id] ?? 0), 0) ?? 0;

  const add = () => {
    const { doc, design } = useEditorStore.getState();
    if (!p || !doc || total === 0) return;
    const groupId = crypto.randomUUID();
    const previewUrl = captureViews(["front"], 240).front;
    const ok = useCart.getState().addMany(
      p.variants
        .filter((v) => (qty[v.id] ?? 0) > 0)
        .map((v) => ({
          productId: p.id,
          variantId: v.id,
          slug: p.slug,
          name: p.name,
          size: v.size,
          imageUrl: p.images[0]?.url ?? null,
          unitPrice: p.basePrice + v.priceDelta,
          currency: p.currency,
          quantity: qty[v.id]!,
          design: doc,
          designName: design.name.trim() || undefined,
          groupId,
          previewUrl,
        })),
    );
    if (!ok) return toast.error(O.cartFull);
    toast.success(O.added, {
      action: { label: O.viewCart, onClick: () => router.push(routes.cart()) },
    });
    onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{O.sizesTitle}</DialogTitle>
        <DialogDescription>{O.sizesLead}</DialogDescription>
      </DialogHeader>
      {product.isError && <p className="type-body-s text-danger">{O.loadFailed}</p>}
      {!p && !product.isError && <Skeleton className="h-48 w-full rounded-xl" />}
      {p && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {p.variants.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="min-w-0">
                <span className="type-label-l block">{v.size}</span>
                <span className="type-body-s block text-fg-secondary tabular-nums">
                  {v.available ? formatMoney(p.basePrice + v.priceDelta, p.currency) : O.soldOut}
                </span>
              </span>
              {v.available && (
                <Stepper
                  className="w-36"
                  value={qty[v.id] ?? 0}
                  min={0}
                  max={MAX_LINE_QUANTITY}
                  step={1}
                  editable
                  format={() => O.quantity(v.size)}
                  onChange={(n) => setQty({ ...qty, [v.id]: n })}
                  decreaseLabel={t.editor.inspector.decrease(O.quantity(v.size))}
                  increaseLabel={t.editor.inspector.increase(O.quantity(v.size))}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {p && (
        <div className="flex items-baseline justify-between">
          <span className="type-body-s text-fg-secondary">{O.pieces(total)}</span>
          <span className="type-heading-m tabular-nums">{formatMoney(amount, p.currency)}</span>
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onBack}>
          {O.back}
        </Button>
        <Button onClick={add} disabled={!p || total === 0}>
          {O.add(total)}
        </Button>
      </DialogFooter>
    </>
  );
}
