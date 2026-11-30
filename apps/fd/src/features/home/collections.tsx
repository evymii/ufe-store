"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Shirt } from "lucide-react";
import type { StoreCategoryDto } from "@ums/shared";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { storeApi } from "@/lib/api/endpoints";
import { t } from "@/i18n";
import { ThreadLine } from "./thread-line";
import { useReducedMotion, useScrollScene } from "./motion";

const MAX_CARDS = 4;
/** Card fills from Figma storyboard 1 (first light, last ink). */
const CARD_TONES = [
  "bg-canvas text-fg",
  "bg-brand-tint text-fg",
  "bg-brand text-fg-inverse",
  "bg-inverse text-fg-inverse",
] as const;

function CollectionCard({
  category,
  index,
  total,
  className,
}: {
  category: StoreCategoryDto;
  index: number;
  total: number;
  className?: string;
}) {
  const href = routes.shop({ category: category.slug });
  return (
    <Link
      href={href}
      aria-label={t.home.collections.open(category.name)}
      className={cn(
        "group relative flex h-120 w-full flex-col justify-between overflow-hidden rounded-xl p-7 lg:h-150",
        CARD_TONES[index % CARD_TONES.length],
        className,
      )}
    >
      <div className="flex items-start justify-between">
        <span className="type-label-s opacity-70">{t.common.pager(index + 1, total)}</span>
        <span className="grid size-11 place-items-center rounded-full bg-surface text-fg transition-transform group-hover:rotate-45">
          <ArrowUpRight className="size-4.5" />
        </span>
      </div>
      {/* Neutral garment tile until collection imagery exists (never a drawn garment). */}
      <Shirt aria-hidden className="mx-auto size-40 stroke-[0.75] opacity-25 lg:size-56" />
      <div className="flex flex-col gap-1">
        <span className="type-display-s">{category.name}</span>
        <span className="type-body-s opacity-70">{t.common.items(category.productCount)}</span>
      </div>
    </Link>
  );
}

/**
 * Figma "Collections · card stack": pinned; each scroll step slides the next card up over the
 * previous one while the index on the left follows. Collections are the admin's categories.
 * Reduced motion: cards are listed one after another.
 */
export function Collections() {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const categories = useQuery({ queryKey: ["categories"], queryFn: storeApi.categories });
  const items = (categories.data ?? []).slice(0, MAX_CARDS);
  const n = items.length;

  useScrollScene(
    root,
    ({ gsap }, el) => {
      const pin = el.querySelector<HTMLElement>("[data-pin]");
      const cards = gsap.utils.toArray<HTMLElement>("[data-card]", el);
      if (!pin || cards.length < 2) return;
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: pin,
          pin: true,
          start: "top top",
          end: () => `+=${window.innerHeight * (cards.length - 1) * 0.8}`,
          scrub: true,
          onUpdate: (self) => setActive(Math.round(self.progress * (cards.length - 1))),
        },
      });
      cards.slice(1).forEach((card) => {
        tl.fromTo(card, { yPercent: 115 }, { yPercent: 0, ease: "none" });
      });
    },
    [n],
  );

  if (categories.isError || (categories.data && n === 0)) return null;

  return (
    <section ref={root} aria-labelledby="collections-title" className="relative bg-page">
      <div
        data-pin
        className="relative mx-auto flex max-w-screen-2xl flex-col gap-10 overflow-hidden px-4 py-16 lg:h-svh lg:max-h-210 lg:flex-row lg:items-center lg:justify-between lg:px-20 lg:py-0"
      >
        <ThreadLine variant="collections" className="-z-0 hidden lg:block" />

        <div className="relative flex flex-col items-start gap-6 lg:w-105">
          <p className="type-label-s text-fg-tertiary">{t.home.collections.eyebrow}</p>
          <h2 id="collections-title" className="type-display-m text-fg lg:type-display-l">
            {t.home.collections.title}
          </h2>
          <p className="type-body-l text-fg-secondary">{t.home.collections.body}</p>
          <ol className="flex flex-col gap-2.5">
            {items.map((c, i) => (
              <li
                key={c.id}
                aria-current={!reduced && i === active ? "step" : undefined}
                className={cn(
                  "type-label-m flex items-center gap-2.5 transition-colors",
                  reduced || i === active ? "text-fg" : "text-fg-tertiary",
                )}
              >
                <span
                  className={cn("size-2", !reduced && i === active ? "bg-brand" : "bg-transparent")}
                />
                {c.name}
              </li>
            ))}
          </ol>
          <Link href={routes.shop()} className={buttonVariants({ variant: "outline" })}>
            {t.home.collections.cta}
          </Link>
        </div>

        <div className="relative w-full lg:w-115">
          {categories.isLoading ? (
            <div className="h-120 animate-pulse rounded-xl bg-canvas lg:h-150" />
          ) : reduced ? (
            <div className="flex flex-col gap-4">
              {items.map((c, i) => (
                <CollectionCard key={c.id} category={c} index={i} total={n} />
              ))}
            </div>
          ) : (
            <>
              {/* Edges of the cards waiting underneath (Figma "Next card edge"). */}
              {n > 1 && (
                <>
                  <span
                    aria-hidden
                    className="absolute inset-x-9 -bottom-8 h-full rounded-xl bg-brand"
                  />
                  <span
                    aria-hidden
                    className="absolute inset-x-4.5 -bottom-4 h-full rounded-xl bg-muted"
                  />
                </>
              )}
              <div className="relative h-120 overflow-hidden rounded-xl lg:h-150">
                {items.map((c, i) => (
                  <div key={c.id} data-card className="absolute inset-0">
                    <CollectionCard category={c} index={i} total={n} className="h-full lg:h-full" />
                  </div>
                ))}
              </div>
              <p className="type-label-s mt-12 text-fg-tertiary">{t.home.collections.hint}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
