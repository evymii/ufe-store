"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Camera, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/lib/routes";
import { storeApi, ordersApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import { t } from "@/i18n";
import { ProductCard, ProductCardSkeleton } from "@/features/products/product-card";
import { orderStorageKey } from "@/features/cart/checkout-page";
import { campusStories, homeMedia } from "./content";
import { useReveal } from "./motion";

const PAGE_SIZE = 4;

/** Figma "Featured": four product cards per page with a page counter. */
export function Featured() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  const [page, setPage] = useState(0);
  const featured = useQuery({
    queryKey: ["products", { featured: true }],
    queryFn: () => storeApi.products({ featured: true, pageSize: 12 }),
  });
  const all = featured.data?.data ?? [];
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const shown = all.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  return (
    <section ref={root} aria-labelledby="featured-title" className="bg-page">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-8 px-4 py-16 lg:gap-12 lg:px-20 lg:py-24">
        <div data-reveal className="flex items-end justify-between gap-4">
          <h2 id="featured-title" className="type-display-m text-fg lg:type-display-l">
            {t.home.featured.title}
          </h2>
          <div className="flex items-center gap-3 lg:gap-6">
            {pages > 1 && (
              <div className="hidden items-center gap-2 sm:flex">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.home.featured.prev}
                  disabled={page === 0}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft />
                </Button>
                <span className="type-label-s text-fg-tertiary">
                  {t.common.pager(page + 1, pages)}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.home.featured.next}
                  disabled={page >= pages - 1}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight />
                </Button>
              </div>
            )}
            <Link href={routes.shop()} className={buttonVariants({ variant: "outline" })}>
              {t.common.viewAll}
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 lg:gap-8">
          {featured.isLoading &&
            Array.from({ length: PAGE_SIZE }, (_, i) => <ProductCardSkeleton key={i} />)}
          {shown.map((p) => (
            <div key={p.id} data-reveal>
              <ProductCard product={p} />
            </div>
          ))}
          {featured.data && all.length === 0 && (
            <p className="type-body-s col-span-full text-fg-secondary">{t.home.featured.empty}</p>
          )}
          {featured.isError && (
            <p className="type-body-s col-span-full text-danger">{t.common.loadFailed}</p>
          )}
        </div>
      </div>
    </section>
  );
}

/** Figma "Word from campus": portrait student videos with their quotes, on ink. */
export function CampusVoices() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  if (campusStories.length === 0) return null;
  return (
    <section ref={root} aria-labelledby="campus-title" className="bg-inverse text-fg-inverse">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-8 px-4 py-16 lg:gap-12 lg:px-20 lg:py-24">
        <div data-reveal className="flex flex-col gap-3">
          <p className="type-label-s text-fg-inverse/60">{t.home.campus.eyebrow}</p>
          <h2 id="campus-title" className="type-display-m lg:type-display-l">
            {t.home.campus.title}
          </h2>
        </div>
        <div className="flex flex-col gap-10 lg:flex-row lg:gap-8">
          {campusStories.map((s, i) => (
            <figure
              key={i}
              data-reveal
              className="flex flex-1 flex-col gap-6 sm:flex-row sm:items-end lg:gap-8"
            >
              <div className="relative h-100 w-full shrink-0 overflow-hidden rounded-lg bg-hero sm:w-75">
                {s.video && (
                  <video
                    className="size-full object-cover"
                    src={s.video}
                    poster={s.poster ?? undefined}
                    controls
                    playsInline
                    preload="none"
                  />
                )}
                {!s.video && (
                  <span
                    aria-hidden
                    className="absolute bottom-4 left-4 grid size-12 place-items-center rounded-full bg-fg-inverse/90 text-fg"
                  >
                    <Play className="size-4.5" />
                  </span>
                )}
              </div>
              <figcaption className="flex flex-1 flex-col gap-5">
                <blockquote className="type-quote">{s.quote}</blockquote>
                <p className="type-label-s flex flex-col gap-1">
                  <span>{s.name}</span>
                  <span className="text-fg-inverse/50">{s.programme}</span>
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Figma "Ending · packaged product". The packaged-product photo is a placeholder until supplied. */
export function Ending() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  const photo = homeMedia.packagedPhoto;
  return (
    <section ref={root} className="bg-brand-tint">
      <div className="mx-auto flex max-w-screen-2xl flex-col items-center gap-6 px-4 pt-16 pb-14 text-center lg:px-20 lg:pt-24 lg:pb-20">
        <p data-reveal className="type-label-s text-fg-brand">
          {t.home.ending.eyebrow}
        </p>
        <h2
          data-reveal
          className="type-display-l flex flex-wrap justify-center gap-x-8 lg:type-display-xl"
        >
          <span className="text-fg">{t.home.ending.titleA}</span>
          <span className="text-fg-brand">{t.home.ending.titleB}</span>
        </h2>
        <div
          data-reveal
          className="grid aspect-[9/5] w-full max-w-225 place-items-center overflow-hidden rounded-xl bg-canvas"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="size-full object-cover" />
          ) : (
            <Camera aria-hidden className="size-10 text-line-strong" />
          )}
        </div>
        <div data-reveal className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link href={routes.studio()} className={buttonVariants({ size: "lg" })}>
            {t.common.startDesign}
          </Link>
          <Link href={routes.shop()} className={buttonVariants({ size: "lg", variant: "outline" })}>
            {t.common.browseReady}
          </Link>
        </div>
        <p className="type-body-s text-fg-secondary">{t.home.ending.pickup}</p>
      </div>
    </section>
  );
}

/** Figma "Track order": guest lookup by order number + phone, no account. */
export function OrderCheck() {
  const router = useRouter();
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const lookup = useMutation({
    mutationFn: () => ordersApi.lookup(number.trim(), { phone: phone.trim() }),
    onSuccess: (order) => {
      // The order page reads the looked-up order from this tab's session (same as checkout).
      sessionStorage.setItem(orderStorageKey(order.number), JSON.stringify(order));
      router.push(routes.order(order.number));
    },
  });
  const notFound = lookup.error instanceof ApiError && lookup.error.status === 404;

  return (
    <section
      id="track-order"
      ref={root}
      aria-labelledby="track-title"
      className="scroll-mt-18 bg-inverse text-fg-inverse"
    >
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-10 px-4 py-16 lg:flex-row lg:items-center lg:gap-20 lg:p-20">
        <div data-reveal className="flex flex-1 flex-col gap-4">
          <p className="type-label-s">{t.home.track.eyebrow}</p>
          <h2 id="track-title" className="type-display-m lg:type-display-l">
            {t.home.track.title}
          </h2>
          <p className="type-body-l max-w-120 opacity-70">{t.home.track.body}</p>
        </div>
        <form
          data-reveal
          className="flex w-full flex-col gap-4 lg:w-120"
          onSubmit={(e) => {
            e.preventDefault();
            if (number.trim() && phone.trim()) lookup.mutate();
          }}
        >
          <label className="flex flex-col gap-2">
            <span className="type-label-m">{t.home.track.number}</span>
            <Input
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder={t.home.track.numberPlaceholder}
              autoComplete="off"
              required
              className="type-body-m h-13 rounded-md border-fg-inverse/35 bg-fg-inverse/8 px-4 text-fg-inverse placeholder:text-fg-inverse/60"
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="type-label-m">{t.home.track.phone}</span>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.home.track.phonePlaceholder}
              type="tel"
              autoComplete="tel"
              required
              className="type-body-m h-13 rounded-md border-fg-inverse/35 bg-fg-inverse/8 px-4 text-fg-inverse placeholder:text-fg-inverse/60"
            />
          </label>
          {lookup.isError && (
            <p role="alert" className="type-body-s text-fg-inverse">
              {notFound ? t.home.track.notFound : t.common.loadFailed}
            </p>
          )}
          <Button
            type="submit"
            variant="inverse"
            size="lg"
            className="w-full"
            disabled={lookup.isPending}
          >
            {t.home.track.submit}
          </Button>
        </form>
      </div>
    </section>
  );
}
