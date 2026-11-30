"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Box,
  PackageSearch,
  Palette,
  ShieldCheck,
  ShoppingBag,
  Type,
  UserX,
} from "lucide-react";
import { formatMoney, type ProductSummaryDto } from "@ums/shared";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { storeApi } from "@/lib/api/endpoints";
import { Swatches } from "@/features/editor/panels/swatch";
import { ProductCard, ProductCardSkeleton } from "./product-card";
import { defaultGarmentColorId, garmentColorOptions, zoneColorsFor } from "./garment-colors";

const ProductPreview3D = dynamic(
  () => import("./product-preview-3d").then((m) => m.ProductPreview3D),
  { ssr: false, loading: () => <HeroPoster /> },
);

function HeroPoster() {
  return (
    <div className="grid size-full place-items-center" aria-hidden>
      <div className="size-56 animate-pulse rounded-full bg-gradient-to-b from-white to-neutral-200/60" />
    </div>
  );
}

const STEPS = [
  {
    icon: Palette,
    title: "Choose your colours",
    body: "Pick body, sleeve, hood and trim colours from the official palette.",
  },
  {
    icon: BadgeCheck,
    title: "Place official marks",
    body: "Position crests, monograms and wordmarks on the chest, back or sleeves.",
  },
  {
    icon: Type,
    title: "Add your lettering",
    body: "Your name, class year or society — set in approved university typefaces.",
  },
  {
    icon: ShoppingBag,
    title: "Check out as a guest",
    body: "No account needed. Add it to your bag and we’ll produce it to order.",
  },
];

const PROMISES = [
  { icon: Box, title: "Live 3D preview", body: "See every change on the garment as you make it." },
  {
    icon: ShieldCheck,
    title: "Officially licensed",
    body: "Only approved marks, fonts and colours.",
  },
  { icon: UserX, title: "No account needed", body: "Order with just your contact details." },
];

/** Smooth scrolling + scroll-linked reveals, only on this marketing page. */
function useMarketingMotion(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cleanup = () => {};
    let cancelled = false;
    void (async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled || !root.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ lerp: 0.12, anchors: { offset: -72 } });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const ctx = gsap.context(() => {
        gsap.from("[data-hero-line]", {
          y: 28,
          opacity: 0,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.08,
        });
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
          gsap.from(el, {
            y: 40,
            opacity: 0,
            duration: 0.8,
            ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 88%" },
          });
        });
      }, root);

      cleanup = () => {
        ctx.revert();
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    })();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [root]);
}

/** Garment noun for CTAs: "Hoodies" → "hoodie", "T-Shirts" → "t-shirt". */
const garmentNoun = (p: ProductSummaryDto) => p.category.name.replace(/s$/, "").toLowerCase();

/** The interactive hero: pick a garment and a colour, see it in 3D, carry both into the studio. */
function Hero({ products, loading }: { products: ProductSummaryDto[]; loading: boolean }) {
  const [slug, setSlug] = useState<string | null>(null);
  const [colorBySlug, setColorBySlug] = useState<Record<string, string>>({});
  const active = products.find((p) => p.slug === slug) ?? products[0] ?? null;

  const config = useQuery({
    queryKey: ["configuration", active?.slug],
    queryFn: () => storeApi.configuration(active!.slug),
    enabled: !!active,
    staleTime: 5 * 60_000,
  });
  const cfg = config.data?.productSlug === active?.slug ? config.data : undefined;

  const options = useMemo(() => (cfg ? garmentColorOptions(cfg) : []), [cfg]);
  const colorId = active && cfg ? (colorBySlug[active.slug] ?? defaultGarmentColorId(cfg)) : null;
  const colorName = options.find((c) => c.id === colorId)?.name;
  const zoneColors = useMemo(() => (cfg ? zoneColorsFor(cfg, colorId) : undefined), [cfg, colorId]);
  // Only carry the colour into the studio when it differs from the default.
  const studioColor = cfg && colorId !== defaultGarmentColorId(cfg) ? colorId : null;

  return (
    <section className="relative overflow-hidden bg-[#f3f2ef]">
      <div className="mx-auto grid max-w-7xl items-center gap-4 px-4 pt-10 pb-10 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:gap-8 lg:pt-14 lg:pb-14">
        <div className="space-y-7 py-4">
          <p
            data-hero-line
            className="text-xs font-medium tracking-[0.25em] text-neutral-500 uppercase"
          >
            Official university store
          </p>
          <h1
            data-hero-line
            className="text-5xl leading-[0.95] font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl"
          >
            Wear the crest.
            <br />
            <span className="text-neutral-400">Make it yours.</span>
          </h1>
          <p data-hero-line className="max-w-md text-base text-pretty text-neutral-600">
            Design heavyweight university apparel in real-time 3D — official marks, approved
            typefaces, your own words.
          </p>

          <div
            data-hero-line
            className="space-y-5 rounded-2xl bg-white/70 p-4 ring-1 ring-black/5 sm:p-5"
          >
            <div>
              <p id="hero-garment-label" className="mb-2 text-xs font-medium text-neutral-500">
                1 · Pick a garment
              </p>
              <div
                role="radiogroup"
                aria-labelledby="hero-garment-label"
                className="flex flex-wrap gap-2"
              >
                {loading &&
                  Array.from({ length: 3 }, (_, i) => (
                    <span
                      key={i}
                      className="h-9 w-28 animate-pulse rounded-full bg-neutral-200/70"
                    />
                  ))}
                {products.map((p) => {
                  const selected = p.slug === active?.slug;
                  return (
                    <button
                      key={p.slug}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSlug(p.slug)}
                      className={cn(
                        "h-9 rounded-full px-4 text-sm transition focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none",
                        selected
                          ? "bg-neutral-900 text-white"
                          : "bg-white text-neutral-700 ring-1 ring-black/10 hover:ring-black/25",
                      )}
                    >
                      {p.name.replace(/^Northbridge\s+/, "")}
                    </button>
                  );
                })}
              </div>
            </div>
            {options.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-neutral-500">
                  2 · Choose a colour{" "}
                  {colorName && <span className="text-neutral-900">— {colorName}</span>}
                </p>
                <Swatches
                  colors={options}
                  value={colorId}
                  size="sm"
                  onChange={(id) => active && setColorBySlug((m) => ({ ...m, [active.slug]: id }))}
                />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {active ? (
                <Link
                  href={routes.editor(active.slug, { color: studioColor ?? undefined })}
                  className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
                >
                  Design your {garmentNoun(active)} <ArrowRight />
                </Link>
              ) : (
                <span className="h-11 w-48 animate-pulse rounded-lg bg-neutral-200/70" />
              )}
              {active && (
                <span className="text-sm text-neutral-500">
                  from{" "}
                  <span className="font-medium text-neutral-900 tabular-nums">
                    {formatMoney(active.basePrice, active.currency)}
                  </span>
                </span>
              )}
            </div>
          </div>
          <Link
            data-hero-line
            href={routes.shop()}
            className="inline-flex items-center gap-1 text-sm font-medium text-neutral-700 underline-offset-4 hover:text-neutral-900 hover:underline"
          >
            Or shop the ready-made collection <ArrowRight className="size-4" />
          </Link>
        </div>

        <div className="relative h-[48vh] min-h-[340px] lg:h-[72vh]">
          {cfg ? (
            <ProductPreview3D config={cfg} zoneColors={zoneColors} />
          ) : config.isError ? (
            <div className="grid size-full place-items-center text-sm text-neutral-500">
              The 3D preview couldn’t load. You can still open the design studio.
            </div>
          ) : (
            <HeroPoster />
          )}
          {active && cfg && (
            <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/80 px-3 py-1 text-xs whitespace-nowrap text-neutral-500 backdrop-blur">
              Drag to rotate · {active.name}
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-black/5 bg-white/40">
        <ul className="mx-auto grid max-w-7xl gap-4 px-4 py-6 sm:grid-cols-3 sm:px-6">
          {PROMISES.map((p) => (
            <li key={p.title} className="flex items-start gap-3">
              <p.icon className="mt-0.5 size-5 shrink-0 text-neutral-700" />
              <div>
                <p className="text-sm font-medium">{p.title}</p>
                <p className="text-sm text-neutral-500">{p.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Categories() {
  const categories = useQuery({ queryKey: ["categories"], queryFn: storeApi.categories });
  if (categories.isError || categories.data?.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
      <div data-reveal className="mb-8 flex items-end justify-between gap-4">
        <h2 className="text-3xl font-semibold tracking-tight">Shop by category</h2>
        <Link
          href={routes.shop()}
          className="shrink-0 text-sm text-neutral-600 hover:text-neutral-900"
        >
          Shop all →
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.isLoading &&
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-neutral-100" />
          ))}
        {categories.data?.map((c, i) => (
          <Link
            key={c.id}
            data-reveal
            href={routes.shop({ category: c.slug })}
            className={cn(
              "group relative flex h-40 flex-col justify-between overflow-hidden rounded-2xl p-6 transition",
              i === 0
                ? "bg-neutral-900 text-white hover:bg-neutral-800"
                : "bg-[#efeeea] text-neutral-900 hover:bg-[#e7e5df]",
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-xl font-semibold tracking-tight">{c.name}</h3>
              <ArrowUpRight className="size-5 shrink-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
            {c.description && (
              <p
                className={cn(
                  "max-w-xs text-sm",
                  i === 0 ? "text-neutral-300" : "text-neutral-600",
                )}
              >
                {c.description}
              </p>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}

function HowItWorks({ studioHref }: { studioHref: string | null }) {
  return (
    <section id="how-it-works" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6">
      <div data-reveal className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl">
          <h2 className="text-3xl font-semibold tracking-tight">How customisation works</h2>
          <p className="mt-2 text-neutral-600">
            Every option comes from the university’s approved brand library, so your piece is always
            on-brand and ready to produce.
          </p>
        </div>
        {studioHref && (
          <Link href={studioHref} className={buttonVariants({ variant: "outline" })}>
            Open the design studio <ArrowRight />
          </Link>
        )}
      </div>
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title} data-reveal className="rounded-2xl border border-neutral-200 p-6">
            <div className="mb-8 flex items-center justify-between">
              <span className="grid size-10 place-items-center rounded-full bg-neutral-100">
                <s.icon className="size-5" />
              </span>
              <span className="text-xs text-neutral-400 tabular-nums">0{i + 1}</span>
            </div>
            <h3 className="font-medium">{s.title}</h3>
            <p className="mt-1 text-sm text-neutral-600">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Featured() {
  const featured = useQuery({
    queryKey: ["products", { featured: true }],
    queryFn: () => storeApi.products({ featured: true, pageSize: 8 }),
  });
  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
      <div data-reveal className="mb-8 flex items-end justify-between">
        <h2 className="text-3xl font-semibold tracking-tight">Featured</h2>
        <Link href={routes.shop()} className="text-sm text-neutral-600 hover:text-neutral-900">
          View all →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {featured.isLoading && Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />)}
        {featured.data?.data.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
        {featured.data && featured.data.data.length === 0 && (
          <p className="col-span-full text-sm text-neutral-500">No featured products yet.</p>
        )}
        {featured.isError && (
          <p className="col-span-full text-sm text-red-600">
            Couldn’t load products. {(featured.error as Error).message}
          </p>
        )}
      </div>
    </section>
  );
}

function TrackOrder() {
  const router = useRouter();
  const [number, setNumber] = useState("");
  return (
    <section id="track-order" className="scroll-mt-20 bg-neutral-900 text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center">
        <div data-reveal className="max-w-lg space-y-3">
          <h2 className="text-3xl font-semibold tracking-tight">No account. No fuss.</h2>
          <p className="text-neutral-400">
            Check out with just your contact and delivery details. Already ordered? Enter your order
            number to see where it’s at.
          </p>
        </div>
        <form
          data-reveal
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (number.trim()) router.push(routes.order(number));
          }}
        >
          <label htmlFor="track-number" className="sr-only">
            Order number
          </label>
          <Input
            id="track-number"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="Order number, e.g. NB-7KQ2M9XA"
            autoComplete="off"
            className="h-11 border-white/15 bg-white/5 text-white placeholder:text-neutral-500"
          />
          <button
            type="submit"
            disabled={!number.trim()}
            className={cn(
              buttonVariants({ size: "lg", variant: "secondary" }),
              "h-11 shrink-0 px-5",
            )}
          >
            <PackageSearch /> Track order
          </button>
        </form>
      </div>
    </section>
  );
}

export function HomePage() {
  const root = useRef<HTMLDivElement>(null);
  useMarketingMotion(root);

  // Hero garments: every customisable product (the catalogue is small; cap at 4 for the picker).
  const catalogue = useQuery({
    queryKey: ["products", { pageSize: 24 }],
    queryFn: () => storeApi.products({ pageSize: 24 }),
  });
  const customisable = useMemo(
    () => (catalogue.data?.data ?? []).filter((p) => p.customizable).slice(0, 4),
    [catalogue.data],
  );

  return (
    <div ref={root}>
      <Hero products={customisable} loading={catalogue.isLoading} />
      <Categories />
      <HowItWorks studioHref={customisable[0] ? routes.editor(customisable[0].slug) : null} />
      <Featured />
      <TrackOrder />
    </div>
  );
}
