"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import { ArrowDown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import type { HomeSectionDto } from "@ums/shared";
import { siteImageSource } from "@/lib/site-image";
import { useReducedMotion, useScrollScene } from "./motion";
import { useHorizontalSwipe } from "./swipe";

/**
 * Figma "Hero": full-bleed garment photos that crossfade on their own and can be swiped (mouse
 * drag, touch, two-finger trackpad swipe, arrow keys). Thin glass progress lines at the bottom
 * show how long each photo stays and jump to one when pressed.
 */
type HeroContent = HomeSectionDto<"hero">;
type HeroSlide = HeroContent["slides"][number];

/** How long each photo stays up. */
const SLIDE_MS = 6000;

export function Hero({ content }: { content: HeroContent }) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const slides = content.slides;
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [offscreen, setOffscreen] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  // Reduced motion: photos change only when the visitor swipes or presses a line.
  const autoplay = count > 1 && !reduced;
  const running = autoplay && !offscreen && !tabHidden;

  const go = useCallback((n: number) => setIndex(((n % count) + count) % count), [count]);
  const step = useCallback((d: 1 | -1) => setIndex((i) => (i + d + count) % count), [count]);

  useScrollScene(root, ({ gsap }) => {
    gsap.from("[data-hero-line]", {
      y: 28,
      opacity: 0,
      duration: 0.9,
      ease: "power3.out",
      stagger: 0.08,
    });
  });

  // Don't advance while nobody can see it.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setOffscreen(!entry?.isIntersecting));
    io.observe(el);
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Trackpad swipe, mouse drag, touch swipe (swipe.ts).
  useHorizontalSwipe(root, step, () => count > 1);

  return (
    <section
      ref={root}
      className="relative isolate flex h-165 touch-pan-y flex-col items-center justify-end gap-4 overflow-hidden bg-hero px-4 pt-6 pb-10 text-center text-fg-inverse max-lg:h-135 max-lg:gap-3 max-lg:pb-8 lg:h-190 lg:gap-6 lg:px-20 lg:pt-20 lg:pb-16"
    >
      <div aria-hidden className="absolute inset-0 -z-10">
        {slides.map((slide, i) => (
          <SlideImage
            key={`${i}-${slide.desktop.url}`}
            slide={slide}
            active={i === index}
            first={i === 0}
          />
        ))}
        {/* Keeps the white headline readable on light photos. */}
        <div className="absolute inset-0 bg-linear-to-t from-inverse/70 via-inverse/20 via-45% to-transparent to-75%" />
      </div>

      <p data-hero-line className="type-label-s">
        {content.eyebrow}
      </p>
      <h1
        data-hero-line
        className="type-display-m text-balance max-lg:type-display-l lg:type-display-xl"
      >
        {content.title}
      </h1>
      <p data-hero-line className="type-body-m max-w-3xl text-fg-inverse/80 lg:type-body-l">
        {content.body}
      </p>
      <div
        data-hero-line
        className="flex w-full flex-col gap-3 max-sm:mt-1 max-sm:flex-row max-sm:gap-2 sm:w-auto sm:flex-row sm:justify-center"
      >
        <Link
          href={routes.studio()}
          className={cn(buttonVariants({ size: "lg" }), "max-sm:flex-1 max-sm:px-3")}
        >
          {t.common.startDesign}
        </Link>
        <Link
          href={routes.shop()}
          className={cn(
            buttonVariants({ size: "lg", variant: "inverse" }),
            "max-sm:flex-1 max-sm:px-3",
          )}
        >
          {t.common.browseReady}
        </Link>
      </div>
      <a
        data-hero-line
        href="#story"
        className={cn("type-label-s mt-2 hidden items-center gap-2 opacity-70 lg:inline-flex")}
      >
        {t.home.hero.scrollCue} <ArrowDown className="size-4" />
      </a>

      {count > 1 && (
        <div
          role="group"
          aria-label={t.home.hero.slides}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") step(1);
            else if (e.key === "ArrowLeft") step(-1);
            else return;
            e.preventDefault();
          }}
          className="absolute inset-x-0 bottom-2 flex justify-center gap-2 lg:bottom-5"
        >
          {slides.map((slide, i) => (
            <button
              key={`${i}-${slide.desktop.url}`}
              type="button"
              aria-label={t.home.hero.slide(i + 1, count)}
              aria-current={i === index ? "true" : undefined}
              onClick={() => go(i)}
              className="group grid h-6 w-10 place-items-center lg:w-16"
            >
              <span className="relative h-0.5 w-full overflow-hidden rounded-full bg-fg-inverse/20 backdrop-blur-sm transition-colors group-hover:bg-fg-inverse/35">
                <span
                  // A new key per slide restarts the fill from empty.
                  key={i === index ? `active-${index}` : "idle"}
                  data-hero-progress={i === index ? "active" : i < index ? "done" : "next"}
                  onAnimationEnd={i === index ? () => step(1) : undefined}
                  style={
                    i === index && autoplay
                      ? ({ "--hero-slide-duration": `${SLIDE_MS}ms` } as CSSProperties)
                      : undefined
                  }
                  className={cn(
                    "absolute inset-0 origin-left rounded-full bg-fg-inverse/70",
                    i > index && "scale-x-0",
                    i === index &&
                      autoplay &&
                      "animate-[hero-progress_var(--hero-slide-duration)_linear_forwards]",
                    i === index && autoplay && !running && "[animation-play-state:paused]",
                  )}
                />
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** One slide as an art-directed <picture>: the landscape crop from tablet width up. */
function SlideImage({
  slide,
  active,
  first,
}: {
  slide: HeroSlide;
  active: boolean;
  first: boolean;
}) {
  const common = { alt: "", sizes: "100vw" };
  const {
    props: { srcSet: desktop },
  } = getImageProps({ ...common, ...siteImageSource(slide.desktop) });
  const {
    props: { srcSet: mobile, ...img },
  } = getImageProps({
    ...common,
    ...siteImageSource(slide.mobile),
    // The first photo is the page's largest paint; the others load right after.
    loading: first ? "eager" : "lazy",
    fetchPriority: first ? "high" : "low",
  });
  return (
    <picture
      className={cn(
        "absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:transition-none",
        active ? "opacity-100" : "opacity-0",
      )}
    >
      <source media="(min-width: 768px)" srcSet={desktop} sizes="100vw" />
      <source srcSet={mobile} sizes="100vw" />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt="" comes from getImageProps */}
      <img {...img} draggable={false} className="size-full object-cover" />
    </picture>
  );
}
