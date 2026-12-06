"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import type { HomeSectionDto } from "@ums/shared";
import { siteImageSource } from "@/lib/site-image";
import { useScrollScene } from "./motion";

const CHAPTER = 3;
const pad = (n: number) => String(n).padStart(2, "0");

/** Small square crop marks at a card's corners, like a print proof. */
function CropMarks() {
  return (
    <>
      {[
        "-top-1.5 -left-1.5",
        "-top-1.5 -right-1.5",
        "-bottom-1.5 -left-1.5",
        "-right-1.5 -bottom-1.5",
      ].map((at) => (
        <span key={at} aria-hidden className={`absolute size-1.5 bg-brand ${at}`} />
      ))}
    </>
  );
}

/** "Нэр, дугаар, анги" — the one feature, with the way into the studio. */
type CloseUpContent = HomeSectionDto<"closeUp">;
type CloseUpShot = CloseUpContent["shots"][number];

function FeatureCard({ content: c, className }: { content: CloseUpContent; className: string }) {
  return (
    <div
      data-cu-feature
      data-cu-reveal
      className={cn(
        "relative flex-col items-start gap-4 border border-line bg-surface p-6 lg:p-8",
        className,
      )}
    >
      <CropMarks />
      <h3 className="type-display-s text-fg">{c.featureTitle}</h3>
      <p className="type-body-l text-fg-secondary">{c.featureBody}</p>
      <Link href={routes.studio()} className={buttonVariants({ size: "lg" })}>
        {c.cta}
      </Link>
    </div>
  );
}

/** "Чинийх." with its full stop in brand blue. */
function Title({ title }: { title: string }) {
  const stop = title.endsWith(".");
  return (
    <>
      {stop ? title.slice(0, -1) : title}
      {stop && <span className="text-brand">.</span>}
    </>
  );
}

function Shot({
  shot,
  index,
  sizes,
  dimmed,
  onHover,
  className,
  big = false,
}: {
  shot: CloseUpShot;
  index: number;
  sizes: string;
  dimmed: boolean;
  onHover: (i: number | null) => void;
  className?: string;
  big?: boolean;
}) {
  return (
    <figure
      data-cu-shot={big ? "big" : "small"}
      data-cu-reveal={big || undefined}
      className={cn("relative", className)}
      onPointerEnter={() => onHover(index)}
      onPointerLeave={() => onHover(null)}
    >
      <div className="relative size-full overflow-hidden rounded-xl">
        <div data-cu-img className="relative size-full">
          <Image
            {...siteImageSource(shot.image)}
            alt={shot.image.alt}
            sizes={sizes}
            className={cn(
              "size-full object-cover object-top transition-[filter] duration-300",
              dimmed && "brightness-95 saturate-50",
            )}
          />
        </div>
        <figcaption
          className={cn(
            "type-label-s absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-2.5 py-1 text-fg",
            big && "lg:bottom-4 lg:left-4",
          )}
        >
          <span className="text-fg-brand">{pad(index + 1)}</span>
          {shot.colour}
        </figcaption>
      </div>
      {big && <CropMarks />}
    </figure>
  );
}

/**
 * "Чинийх." — real product photography on a light studio backdrop: one large shot and three
 * colourways stacked beside it (docs/motion-spec.md § 3).
 *
 * Not pinned: the section has its natural height and flows into its neighbours. On desktop the
 * sequence is scrubbed while it scrolls into view: the large shot starts nearer the centre and
 * slightly zoomed, glides into its slot while the photo eases out (a slow push-out so stills feel alive); the three colourway
 * cards are then dealt in from the right one by one, each lighting up its line in the legend;
 * the headline rises out of a mask and the feature card arrives last. Phones get a stacked
 * layout with fade-ups. Without motion everything is simply in its final place.
 */
export function CloseUp({ content }: { content: CloseUpContent }) {
  const root = useRef<HTMLElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const shots = content.shots;
  const [big, ...side] = shots;

  useScrollScene(root, ({ gsap }, el) => {
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      const stage = el.querySelector<HTMLElement>("[data-cu-stage]");
      const bigCard = el.querySelector<HTMLElement>('[data-cu-shot="big"]');
      if (!stage || !bigCard) return;
      const smalls = el.querySelectorAll<HTMLElement>('[data-cu-shot="small"]');
      const legend = el.querySelectorAll<HTMLElement>("[data-cu-legend]");
      // Offsets are layout positions inside the stage (offsetParent), so transforms never skew
      // them. The big shot starts half-way towards the centre and glides into its slot.
      const towardCentre = () =>
        (stage.clientWidth / 2 - (bigCard.offsetLeft + bigCard.offsetWidth / 2)) * 0.5;

      // No pin: the section keeps its natural height and flows into its neighbours; the
      // sequence plays while it scrolls into view and is complete once its top nears the header.
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        scrollTrigger: {
          trigger: stage,
          start: "top 85%",
          end: "top 20%",
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      });
      tl.from(bigCard, { x: towardCentre, scale: 0.9, duration: 0.45, ease: "power2.inOut" }, 0)
        .from(
          bigCard.querySelector("[data-cu-img]"),
          { scale: 1.18, duration: 0.8, ease: "none" },
          0,
        )
        .from("[data-cu-chapter]", { opacity: 0, y: 12, duration: 0.15 }, 0.1)
        .from("[data-cu-title]", { yPercent: 110, duration: 0.25 }, 0.2)
        .from("[data-cu-legend-list]", { opacity: 0, y: 12, duration: 0.15 }, 0.3);
      if (legend[0]) tl.fromTo(legend[0], { opacity: 0.35 }, { opacity: 1, duration: 0.06 }, 0.35);
      smalls.forEach((card, i) => {
        const at = 0.3 + i * 0.1;
        tl.from(
          card,
          { xPercent: 120, yPercent: 10, rotate: 7 - i * 4, opacity: 0, duration: 0.24 },
          at,
        ).from(
          card.querySelector("[data-cu-img]"),
          { scale: 1.2, duration: 0.4, ease: "none" },
          at,
        );
        // The colourway's legend line lights up as its card lands.
        const line = legend[i + 1];
        if (line) tl.fromTo(line, { opacity: 0.35 }, { opacity: 1, duration: 0.06 }, at + 0.18);
      });
      tl.from("[data-cu-feature]", { opacity: 0, y: 32, duration: 0.2 }, 0.65);
    });
    mm.add("(max-width: 1023px)", () => {
      el.querySelectorAll<HTMLElement>("[data-cu-reveal]").forEach((item) => {
        gsap.from(item, {
          y: 28,
          opacity: 0,
          duration: 0.7,
          ease: "power2.out",
          scrollTrigger: { trigger: item, start: "top 88%", once: true },
        });
      });
    });
    return () => mm.revert();
  });

  if (!big) return null;
  const dim = (i: number) => hovered !== null && hovered !== i;

  return (
    <section ref={root} aria-label={content.title} className="overflow-x-clip bg-studio">
      <div
        data-cu-stage
        className="relative mx-auto flex max-w-screen-2xl flex-col gap-8 px-4 py-16 lg:flex-row lg:items-stretch lg:justify-between lg:gap-16 lg:px-20 lg:py-24"
      >
        {/* Copy column */}
        <div className="flex flex-col gap-8 lg:max-w-110 lg:min-w-0 lg:flex-1 lg:justify-between">
          <div className="flex flex-col gap-4 lg:gap-6">
            <p
              data-cu-chapter
              data-cu-reveal
              className="type-label-s flex items-center gap-2 text-fg-secondary"
            >
              <span className="text-fg-brand">{pad(CHAPTER)}</span>
              <span aria-hidden className="h-px w-6 bg-line-strong" />
              {content.chapter}
            </p>
            <h2 data-cu-reveal className="overflow-hidden pb-1">
              <span data-cu-title className="type-display-l block text-fg lg:type-display-xl">
                <Title title={content.title} />
              </span>
            </h2>
            {/* Desktop legend: one line per colourway, lit as its card lands. */}
            <ol
              data-cu-legend-list
              aria-label={content.colourways || undefined}
              className="hidden flex-col border-t border-line-strong lg:flex"
            >
              {shots.map((s, i) => (
                <li
                  key={i}
                  data-cu-legend
                  onPointerEnter={() => setHovered(i)}
                  onPointerLeave={() => setHovered(null)}
                  className={cn(
                    "type-label-m flex items-center gap-3 border-b border-line-strong py-2.5 transition-colors",
                    hovered === i ? "text-fg-brand" : "text-fg",
                  )}
                >
                  <span className="text-fg-secondary tabular-nums">{pad(i + 1)}</span>
                  {s.colour}
                  <span
                    aria-hidden
                    className={cn(
                      "ml-auto h-0.5 bg-brand transition-all duration-300",
                      hovered === i ? "w-8" : "w-0",
                    )}
                  />
                </li>
              ))}
            </ol>
          </div>

          <FeatureCard content={content} className="hidden lg:flex" />
        </div>

        {/* Gallery: big shot + three colourways stacked from the top */}
        <div className="flex flex-col gap-3 lg:grid lg:w-full lg:max-w-170 lg:grid-cols-7 lg:gap-4">
          <Shot
            big
            shot={big}
            index={0}
            sizes="(min-width: 1024px) 32vw, 100vw"
            dimmed={dim(0)}
            onHover={setHovered}
            className="aspect-4/5 w-full lg:col-span-5 lg:aspect-5/8"
          />
          <div
            data-cu-reveal
            className="grid grid-cols-3 gap-3 lg:col-span-2 lg:flex lg:flex-col lg:justify-between"
          >
            {side.map((s, i) => (
              <Shot
                key={i}
                shot={s}
                index={i + 1}
                sizes="(min-width: 1024px) 14vw, 33vw"
                dimmed={dim(i + 1)}
                onHover={setHovered}
                className="aspect-4/5 w-full"
              />
            ))}
          </div>
        </div>

        {/* Phones: the feature card follows the photos. */}
        <FeatureCard content={content} className="flex lg:hidden" />
      </div>
    </section>
  );
}
