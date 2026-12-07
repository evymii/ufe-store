"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/lib/routes";
import { storeApi, ordersApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import type { HomeSectionDto } from "@ums/shared";
import { t } from "@/i18n";
import { ProductCard, ProductCardSkeleton } from "@/features/products/product-card";
import { orderStorageKey } from "@/features/cart/checkout-page";
import { useReveal } from "./motion";

const PAGE_SIZE = 4;

/** Figma "Featured": four product cards per page with a page counter. */
export function Featured({ content }: { content: HomeSectionDto<"featured"> }) {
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
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-8 px-4 py-16 max-lg:gap-4 max-lg:py-8 lg:gap-12 lg:px-20 lg:py-24">
        <div data-reveal className="flex items-end justify-between gap-4">
          <h2 id="featured-title" className="type-display-m text-fg lg:type-display-l">
            {content.title}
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
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 max-lg:gap-x-3 max-lg:gap-y-5 lg:grid-cols-4 lg:gap-8">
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

/** Figma "Track order": guest lookup by order number + phone, no account. */
export function OrderCheck({ content }: { content: HomeSectionDto<"track"> }) {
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
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-8 px-4 py-12 max-lg:gap-4 max-lg:py-8 lg:flex-row lg:items-center lg:gap-16 lg:px-20 lg:py-14">
        <div data-reveal className="flex flex-1 flex-col gap-3">
          <h2 id="track-title" className="type-display-s">
            {content.title}
          </h2>
          <p className="type-body-m max-w-110 opacity-70">{content.body}</p>
        </div>
        <form
          data-reveal
          className="flex w-full flex-col gap-3 lg:w-100"
          onSubmit={(e) => {
            e.preventDefault();
            if (number.trim() && phone.trim()) lookup.mutate();
          }}
        >
          <label className="flex flex-col gap-1.5">
            <span className="type-label-s opacity-70">{t.home.track.number}</span>
            <Input
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder={t.home.track.numberPlaceholder}
              autoComplete="off"
              required
              className="type-body-s h-11 rounded-md border-fg-inverse/35 bg-fg-inverse/8 px-3.5 text-fg-inverse placeholder:text-fg-inverse/60"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="type-label-s opacity-70">{t.home.track.phone}</span>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.home.track.phonePlaceholder}
              type="tel"
              autoComplete="tel"
              required
              className="type-body-s h-11 rounded-md border-fg-inverse/35 bg-fg-inverse/8 px-3.5 text-fg-inverse placeholder:text-fg-inverse/60"
            />
          </label>
          {lookup.isError && (
            <p role="alert" className="type-body-s text-fg-inverse">
              {notFound ? t.home.track.notFound : t.common.loadFailed}
            </p>
          )}
          <Button type="submit" variant="inverse" className="w-full" disabled={lookup.isPending}>
            {t.home.track.submit}
          </Button>
        </form>
      </div>
    </section>
  );
}
