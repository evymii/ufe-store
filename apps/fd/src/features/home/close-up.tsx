"use client";

import { useRef } from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { homeMedia } from "./content";
import { useScrollScene } from "./motion";

const CHAPTER = 4;

function Corner({ className }: { className: string }) {
  return <span aria-hidden className={`absolute size-2 bg-surface ${className}`} />;
}

/**
 * Figma "Detail · on a person" + motion storyboard 2: the photo enters as a rounded card, grows
 * with the scroll until it fills the screen, then the headline and feature card fade in.
 * Without motion it is simply the final full-bleed state.
 */
export function CloseUp() {
  const root = useRef<HTMLElement>(null);
  const photo = homeMedia.closeUpPhoto;

  useScrollScene(root, ({ gsap }, el) => {
    const pin = el.querySelector<HTMLElement>("[data-pin]");
    const media = el.querySelector<HTMLElement>("[data-media]");
    if (!pin || !media) return;
    const tl = gsap.timeline({
      scrollTrigger: { trigger: pin, pin: true, start: "top top", end: "+=120%", scrub: true },
    });
    tl.fromTo(
      media,
      { clipPath: "inset(18% 22% 18% 22% round 24px)" },
      { clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "none", duration: 1 },
    ).from("[data-closeup-text]", { opacity: 0, y: 24, stagger: 0.1, duration: 0.35 }, 0.75);
  });

  return (
    <section ref={root} aria-label={t.home.closeUp.title}>
      <div
        data-pin
        className="relative h-160 overflow-hidden bg-page lg:h-svh lg:max-h-180 lg:min-h-150"
      >
        <div data-media className="absolute inset-0 bg-hero">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="size-full object-cover" />
          )}
        </div>

        <div className="relative flex h-full flex-col justify-between gap-8 p-4 py-10 text-fg-inverse lg:p-20 lg:pt-22">
          <h2 data-closeup-text className="type-display-l lg:type-display-xl">
            {t.home.closeUp.title}
          </h2>

          <div className="flex flex-col-reverse gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div
              data-closeup-text
              aria-hidden
              className="inline-flex items-center gap-3.5 self-start border border-fg-inverse/30 bg-fg-inverse/8 px-4 py-3"
            >
              <span className="type-display-s text-brand-tint">
                {String(CHAPTER).padStart(2, "0")}
              </span>
              <span className="type-label-s flex flex-col gap-0.5">
                <span>{t.home.closeUp.chapter}</span>
                <span className="text-fg-inverse/60">
                  {t.common.pager(CHAPTER, t.home.story.steps.length)}
                </span>
              </span>
              <Play className="size-3.5" />
            </div>

            <div
              data-closeup-text
              className="relative flex flex-col items-start gap-5 border border-fg-inverse/30 bg-inverse/45 p-6 lg:w-110 lg:p-8"
            >
              <Corner className="-top-1 -left-1" />
              <Corner className="-top-1 -right-1" />
              <Corner className="-bottom-1 -left-1" />
              <Corner className="-right-1 -bottom-1" />
              <h3 className="type-display-s">{t.home.closeUp.featureTitle}</h3>
              <p className="type-body-l text-fg-inverse/80">{t.home.closeUp.featureBody}</p>
              <Link
                href={routes.studio()}
                className={buttonVariants({ size: "lg", variant: "inverse" })}
              >
                {t.home.closeUp.cta}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
