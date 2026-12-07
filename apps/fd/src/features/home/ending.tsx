"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import type { HomeSectionDto } from "@ums/shared";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { siteImageSource } from "@/lib/site-image";
import { useReveal, useScrollScene } from "./motion";

/**
 * How each package lands (docs/motion-spec.md § 10). `rest` is the angle it settles at (a static
 * class, so the markup is already the final state); `fall` is the extra turn and `lift` the height,
 * in package heights, it drops from; `float` offsets the idle bob so the two never move together.
 */
const LANDING = [
  { rest: "-rotate-6", fall: -18, lift: 1.5, land: 0, float: 0 },
  {
    rest: "rotate-3 mt-12 -ml-6 max-lg:mt-8 lg:mt-20 lg:-ml-12",
    fall: 14,
    lift: 1.9,
    land: 0.18,
    float: 1.1,
  },
] as const;

/**
 * Figma "Ending · packaged product": the season line, "Өмсөхөд бэлэн." and the two packed products.
 * Not pinned: as the stage scrolls in, the packages drop in from above the section (scrubbed, so
 * they follow the scroll), turn to their resting angle and keep floating; a shadow firms up under
 * each as it lands.
 */
export function Ending({ content }: { content: HomeSectionDto<"ending"> }) {
  const root = useRef<HTMLElement>(null);
  useReveal(root);

  useScrollScene(root, ({ gsap }, el) => {
    const packs = gsap.utils.toArray<HTMLElement>("[data-pack]", el);
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: el.querySelector("[data-pack-stage]"),
        start: "top bottom",
        end: "center 60%",
        scrub: 1.2,
      },
    });
    packs.forEach((pack, i) => {
      const { fall, lift, land } = LANDING[i] ?? LANDING[0];
      tl.from(
        pack.querySelector("[data-pack-drop]"),
        {
          yPercent: -100 * lift,
          rotation: fall,
          ease: "back.out(1.1)",
          duration: 1,
        },
        land,
      ).from(
        pack.querySelector("[data-pack-shadow]"),
        { scale: 0.3, opacity: 0, ease: "power2.in", duration: 1 },
        land,
      );
    });
    // Idle float, independent of scroll: on its own element so it adds to the landing.
    packs.forEach((pack, i) => {
      gsap.to(pack.querySelector("[data-pack-float]"), {
        y: -8,
        rotation: 1,
        duration: 2,
        ease: "sine.inOut",
        yoyo: true,
        repeat: -1,
        delay: LANDING[i]?.float ?? 0,
      });
    });
  });

  return (
    <section ref={root} data-section="ending" className="overflow-clip bg-brand-tint">
      <div className="mx-auto flex max-w-screen-2xl flex-col items-center gap-6 px-4 pt-16 pb-14 text-center max-lg:gap-4 max-lg:pt-8 max-lg:pb-8 lg:px-20 lg:pt-24 lg:pb-20">
        <p data-reveal className="type-label-s text-fg-brand">
          {content.eyebrow}
        </p>
        <h2
          data-reveal
          className="type-display-l flex flex-wrap justify-center gap-x-8 max-lg:gap-x-3 lg:type-display-xl"
        >
          <span className="text-fg">{content.titleA}</span>
          <span className="text-fg-brand">{content.titleB}</span>
        </h2>

        <div
          data-pack-stage
          className="relative z-10 flex w-full max-w-200 justify-center pb-6 max-lg:pb-2"
        >
          {content.packages.map(({ image }, i) => (
            <div key={i} data-pack className={cn("relative w-1/2 max-w-90", LANDING[i]?.rest)}>
              <div
                data-pack-shadow
                aria-hidden
                className="absolute inset-x-1/6 bottom-5 h-6 rounded-full bg-fg/15 blur-lg"
              />
              <div data-pack-drop className="will-change-transform">
                <div data-pack-float>
                  <Image
                    {...siteImageSource(image)}
                    alt={image.alt}
                    sizes="(min-width: 1024px) 360px, 50vw"
                    className="h-auto w-full drop-shadow-xl"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div
          data-reveal
          className="flex w-full flex-col gap-3 max-sm:flex-row max-sm:gap-2 sm:w-auto sm:flex-row"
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
              buttonVariants({ size: "lg", variant: "outline" }),
              "max-sm:flex-1 max-sm:px-3",
            )}
          >
            {t.common.browseReady}
          </Link>
        </div>
        <p className="type-body-s text-fg-secondary">{content.pickup}</p>
      </div>
    </section>
  );
}
