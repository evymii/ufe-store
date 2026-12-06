"use client";

import { useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Shirt } from "lucide-react";
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";
import { formatMoney, type HomeSectionDto, type SiteImageDto } from "@ums/shared";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { storeApi } from "@/lib/api/endpoints";
import { t } from "@/i18n";
import { ProductImage } from "@/features/products/product-card";
import { siteImageSource } from "@/lib/site-image";
import { LogoSketch } from "./logo-sketch";
import { pinBelowHeader, useMotion, useReducedMotion, useScrollScene } from "./motion";

/**
 * docs/motion-spec.md § 5 · Collections card stack (Figma "Collections · card stack" + motion
 * storyboard 1). Cards 1–3 are the admin's categories; card 4 is "Сарын онцлох", the store's
 * featured product. All cards share one slot; while the section is pinned each transition slides
 * the next card up over the current one.
 */

const MAX_CATEGORIES = 3;
/** Pin length per transition, in viewport heights (spec: +=300% desktop, +=240% phones). */
const PIN_PER_STEP = { desktop: 1, mobile: 0.8 } as const;
/** Share of a transition the incoming card spends rising; the rest is a hold. */
const RISE = 0.8;
/** The index marker moves when the incoming card is halfway up. */
const MARKER_AT = RISE / 2;

/** Figma card fills, first light to last ink; `edge` is the strip that peeks below the slot. */
const TONES = [
  { card: "bg-canvas text-fg", edge: "bg-canvas" },
  { card: "bg-brand-tint text-fg", edge: "bg-brand-tint" },
  { card: "bg-brand text-fg-inverse", edge: "bg-brand" },
  { card: "bg-inverse text-fg-inverse", edge: "bg-inverse" },
] as const;

type CollectionsContent = HomeSectionDto<"collections">;

interface StackCard {
  key: string;
  href: string;
  /** Name in the index and on the card. */
  name: string;
  /** Shorter index label for the phone row (Figma "Index", mobile). */
  shortName?: string;
  meta: string;
  tile: ReactNode;
  /** Studio photograph filling the card (Admin › Content); without one the card keeps its tone. */
  image?: SiteImageDto;
}

/** Photo cards sit on the studio grey with a hairline and shadow, so a rising card reads over
 *  the one it covers; the strips peeking below the slot match. */
const PHOTO_TONE = {
  card: "border border-line bg-studio text-fg shadow-xl",
  edge: "border border-line bg-studio",
} as const;

const toneOf = (card: StackCard, index: number) =>
  card.image ? PHOTO_TONE : TONES[index % TONES.length]!;

const garmentTile = (
  // Neutral garment tile until collection imagery exists (never a drawn garment).
  <Shirt aria-hidden className="mx-auto size-40 stroke-[0.75] opacity-25 lg:size-56" />
);

function useStackCards(content: CollectionsContent) {
  const imageFor = (key: string) => content.images.find((i) => i.key === key)?.image;
  const categories = useQuery({ queryKey: ["categories"], queryFn: storeApi.categories });
  const featured = useQuery({
    queryKey: ["products", { featured: true, pageSize: 1 }],
    queryFn: () => storeApi.products({ featured: true, pageSize: 1 }),
  });
  const cards: StackCard[] = (categories.data ?? []).slice(0, MAX_CATEGORIES).map((c) => ({
    key: c.id,
    href: routes.shop({ category: c.slug }),
    name: c.name,
    meta: t.common.items(c.productCount),
    tile: garmentTile,
    image: imageFor(c.slug),
  }));
  const product = featured.data?.data[0];
  if (product) {
    cards.push({
      key: `featured-${product.id}`,
      href: routes.product(product.slug),
      name: content.featured,
      shortName: content.featuredShort,
      meta: `${product.name} · ${formatMoney(product.basePrice, product.currency)}`,
      image: imageFor("featured"),
      tile: product.image ? (
        <div className="mx-auto aspect-square w-3/5 overflow-hidden rounded-lg">
          <ProductImage product={product} />
        </div>
      ) : (
        garmentTile
      ),
    });
  }
  return {
    cards,
    loading: categories.isLoading || featured.isLoading,
    failed: categories.isError,
  };
}

function CollectionCard({
  card,
  index,
  total,
  className,
}: {
  card: StackCard;
  index: number;
  total: number;
  className?: string;
}) {
  return (
    <Link
      href={card.href}
      aria-label={t.home.collections.open(card.name)}
      className={cn(
        "group relative flex h-110 w-full flex-col justify-between overflow-hidden rounded-xl p-7 lg:h-150",
        toneOf(card, index).card,
        className,
      )}
    >
      {card.image && (
        <Image
          {...siteImageSource(card.image)}
          alt=""
          sizes="(min-width: 1024px) 460px, 100vw"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-103"
        />
      )}
      <div className="relative flex items-start justify-between">
        <span className="type-label-s opacity-70">{t.common.pager(index + 1, total)}</span>
        <span className="grid size-11 place-items-center rounded-full bg-surface text-fg transition-transform group-hover:rotate-45">
          <ArrowUpRight className="size-4.5" />
        </span>
      </div>
      {!card.image && card.tile}
      <div className="relative flex flex-col gap-1">
        <span className="type-display-s">{card.name}</span>
        <span className="type-body-s opacity-70">{card.meta}</span>
      </div>
    </Link>
  );
}

/** Pin progress at which card `n` (1-based) has fully arrived. */
const arrivedAt = (card: number, total: number) =>
  card <= 1 ? 0 : (card - 2 + RISE) / (total - 1);

/** Active card (1-based) for pin progress `p`: a card counts once it is halfway up. */
function cardAt(p: number, total: number) {
  const local = p * (total - 1);
  let card = 1;
  for (let k = 1; k < total; k++) if (local - (k - 1) >= MARKER_AT) card = k + 1;
  return card;
}

export function Collections({ content }: { content: CollectionsContent }) {
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<ScrollTriggerType | null>(null);
  const reduced = useReducedMotion();
  const motion = useMotion();
  const [active, setActive] = useState(1);
  const { cards, loading, failed } = useStackCards(content);
  const n = cards.length;

  useScrollScene(
    root,
    ({ gsap }, el) => {
      const pin = el.querySelector<HTMLElement>("[data-pin]");
      const slides = gsap.utils.toArray<HTMLElement>("[data-stack-card]", el);
      if (!pin || slides.length < 2) return;
      const steps = slides.length - 1;
      const mm = gsap.matchMedia();
      mm.add({ desktop: "(min-width: 1024px)", mobile: "(max-width: 1023px)" }, (ctx) => {
        const perStep = ctx.conditions?.desktop ? PIN_PER_STEP.desktop : PIN_PER_STEP.mobile;
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: pin,
            pin: true,
            start: pinBelowHeader,
            end: () => `+=${window.innerHeight * steps * perStep}`,
            scrub: 0.6,
            invalidateOnRefresh: true,
            onUpdate: (self) => setActive(cardAt(self.progress, slides.length)),
          },
        });
        trigger.current = tl.scrollTrigger ?? null;
        // Cards waiting their turn sit below the slot; keep them out of sight until it comes.
        gsap.set(slides.slice(1), { visibility: "hidden" });
        // Transition k occupies [k-1, k] on the timeline, i.e. p in [(k-1)/steps, k/steps].
        slides.slice(1).forEach((incoming, i) => {
          const current = slides[i]!;
          tl.set(incoming, { visibility: "visible" }, i + 0.001);
          tl.fromTo(incoming, { yPercent: 110 }, { yPercent: 0, duration: RISE, ease: "none" }, i)
            .fromTo(
              current,
              { scale: 1, opacity: 1 },
              { scale: 0.96, opacity: 0.55, duration: RISE, ease: "none" },
              i,
            )
            // Fully covered: take it out of rendering (restored when scrolling back).
            .set(current, { visibility: "hidden" }, i + RISE);
        });
        tl.set({}, {}, steps); // hold at the end of the last transition
        return () => {
          trigger.current = null;
          setActive(1);
        };
      });
      return () => mm.revert();
    },
    [n],
  );

  if (failed || (!loading && n === 0)) return null;

  const pinned = !reduced && n > 1;
  const upcoming = pinned ? cards.slice(active, active + 2) : [];

  const goTo = (card: number) => {
    const st = trigger.current;
    if (!st || !motion) return;
    motion.scrollTo(st.start + (st.end - st.start) * arrivedAt(card, n));
  };

  return (
    <section
      ref={root}
      data-section="collections"
      data-card={pinned ? active : undefined}
      aria-labelledby="collections-title"
      className="relative bg-page"
    >
      {/* Full-width pinned frame; the logo sketch is laid out across it. */}
      <div data-pin className={cn("relative overflow-hidden", pinned && "h-below-header")}>
        {pinned && !loading && <LogoSketch className="hidden lg:block" />}
        <div
          className={cn(
            "relative mx-auto flex max-w-screen-2xl flex-col gap-6 overflow-hidden px-4 py-10 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-20",
            pinned ? "h-full lg:py-0" : "lg:flex-wrap lg:py-24",
          )}
        >
          <div
            data-thread-copy
            className="relative flex flex-col items-start gap-4 lg:w-105 lg:gap-6"
          >
            <p className="type-label-s text-fg-tertiary">{content.eyebrow}</p>
            <h2 id="collections-title" className="type-display-m text-fg lg:type-display-l">
              <span className="lg:hidden">{content.titleShort}</span>
              <span className="hidden lg:inline">{content.title}</span>
            </h2>
            <p className="type-body-l hidden text-fg-secondary lg:block">
              {content.body}
            </p>
            <ol
              aria-label={t.home.collections.index}
              className="flex flex-wrap gap-x-4 gap-y-2.5 lg:flex-col"
            >
              {(loading ? [] : cards).map((c, i) => {
                const current = pinned && i + 1 === active;
                const label = (
                  <>
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 transition-colors",
                        current ? "bg-brand" : "bg-transparent",
                      )}
                    />
                    <span className="lg:hidden">{c.shortName ?? c.name}</span>
                    <span className="hidden lg:inline">{c.name}</span>
                  </>
                );
                const tone = current || !pinned ? "text-fg" : "text-fg-tertiary";
                return (
                  <li key={c.key}>
                    {pinned && motion ? (
                      <button
                        type="button"
                        aria-current={current ? "step" : undefined}
                        aria-label={t.home.collections.goTo(c.name)}
                        onClick={() => goTo(i + 1)}
                        className={cn(
                          "type-label-m flex items-center gap-2.5 transition-colors hover:text-fg",
                          tone,
                        )}
                      >
                        {label}
                      </button>
                    ) : (
                      <span className={cn("type-label-m flex items-center gap-2.5", tone)}>
                        {label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            <Link
              href={routes.shop()}
              className={cn(buttonVariants({ variant: "outline" }), "hidden lg:inline-flex")}
            >
              {content.cta}
            </Link>
          </div>

          {loading ? (
            <div className="relative h-110 w-full animate-pulse rounded-xl bg-canvas lg:h-150 lg:w-115" />
          ) : !pinned ? (
            // Reduced motion (or a single card): a 2×2 grid on desktop, a list on phones.
            <div className="relative grid w-full gap-4 lg:grid-cols-2">
              {cards.map((c, i) => (
                <CollectionCard key={c.key} card={c} index={i} total={n} />
              ))}
            </div>
          ) : (
            <div data-thread-stack className="relative w-full lg:w-115">
              {/* The slot: no overflow clipping here, so the incoming card is seen rising from
                below it; the pinned section clips instead. */}
              <div className="relative h-110 lg:h-150">
                {/* "Next card" edges: the next two cards' colours, one fewer per arrival. */}
                {/* Farther strip first so the nearer one paints over it; cards (z ≥ 1) cover both. */}
                {upcoming
                  .map((c, j) => ({ c, j }))
                  .reverse()
                  .map(({ c, j }) => (
                    <span
                      key={c.key}
                      aria-hidden
                      data-edge
                      className={cn(
                        "absolute h-full rounded-xl",
                        j === 0 ? "inset-x-4.5 -bottom-4" : "inset-x-9 -bottom-8",
                        toneOf(c, active + j).edge,
                      )}
                    />
                  ))}
                {cards.map((c, i) => (
                  <div
                    key={c.key}
                    data-stack-card
                    style={{ zIndex: i + 1 }}
                    className="absolute inset-0"
                  >
                    <CollectionCard card={c} index={i} total={n} className="h-full lg:h-full" />
                  </div>
                ))}
              </div>
              <p className="type-label-s mt-12 hidden text-fg-tertiary lg:block">
                {t.home.collections.hint}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
