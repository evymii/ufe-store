"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, Pause, Play } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { homeMedia } from "./content";
import { useReducedMotion, useScrollScene } from "./motion";

/** Figma "Hero · Video": muted looping campus video over the brand gradient. */
export function Hero() {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const media = homeMedia.heroVideo;
  const [paused, setPaused] = useState(false);
  // Reduced motion: never autoplay; the poster stays until the visitor presses play.
  const playing = !!media && !reduced && !paused;

  useScrollScene(root, ({ gsap }) => {
    gsap.from("[data-hero-line]", {
      y: 28,
      opacity: 0,
      duration: 0.9,
      ease: "power3.out",
      stagger: 0.08,
    });
  });

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setPaused(false);
    } else {
      el.pause();
      setPaused(true);
    }
  };

  return (
    <section
      ref={root}
      className="relative isolate flex h-165 flex-col items-center justify-end gap-4 overflow-hidden bg-hero px-4 py-6 text-center text-fg-inverse lg:h-190 lg:gap-6 lg:px-20 lg:pt-20 lg:pb-16"
    >
      {media && (
        <>
          <video
            ref={video}
            className="absolute inset-0 -z-10 size-full object-cover"
            poster={media.poster}
            autoPlay={playing}
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden
          >
            <source src={media.mobile} media="(max-width: 767px)" type="video/mp4" />
            <source src={media.desktop} type="video/mp4" />
          </video>
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? t.common.pause : t.common.play}
            className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-fg-inverse/15 backdrop-blur-sm transition-colors hover:bg-fg-inverse/25 lg:top-8 lg:right-20 lg:size-12"
          >
            {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
          </button>
        </>
      )}

      <p data-hero-line className="type-label-s">
        {t.home.hero.eyebrow}
      </p>
      <h1 data-hero-line className="type-display-m text-balance lg:type-display-xl">
        {t.home.hero.title}
      </h1>
      <p data-hero-line className="type-body-m max-w-3xl text-fg-inverse/80 lg:type-body-l">
        {t.home.hero.body}
      </p>
      <div
        data-hero-line
        className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center"
      >
        <Link href={routes.studio()} className={buttonVariants({ size: "lg" })}>
          {t.common.startDesign}
        </Link>
        <Link href={routes.shop()} className={buttonVariants({ size: "lg", variant: "inverse" })}>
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
    </section>
  );
}
