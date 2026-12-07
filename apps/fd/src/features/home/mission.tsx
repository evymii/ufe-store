"use client";

import { useRef } from "react";
import { Target } from "lucide-react";
import type { HomeSectionDto } from "@ums/shared";
import { useScrollScene } from "./motion";

/**
 * "Mission": the store's goal and principles as a quiet, centred statement — a thin brand icon,
 * a monospaced, widely tracked title and two short paragraphs (docs/motion-spec.md § 9).
 *
 * As it scrolls in, the icon settles, the title types out letter by letter and the paragraphs
 * fade up one after the other. Without motion the text is simply there.
 */
export function Mission({ content }: { content: HomeSectionDto<"mission"> }) {
  const root = useRef<HTMLElement>(null);
  const { titleLines, paragraphs } = content;
  const title = titleLines.join(" ");

  useScrollScene(root, ({ gsap }, el) => {
    const chars = el.querySelectorAll<HTMLElement>("[data-char]");
    const tl = gsap.timeline({
      scrollTrigger: { trigger: el, start: "top 75%", once: true },
    });
    tl.from("[data-mission-icon]", {
      opacity: 0,
      scale: 0.6,
      y: 8,
      duration: 0.5,
      ease: "back.out(2)",
    })
      // Typewriter: each letter switches on (no fade), at a steady typing pace.
      .from(chars, { opacity: 0, duration: 0.01, stagger: 0.07, ease: "none" }, 0.25)
      .from(
        "[data-mission-text]",
        { opacity: 0, y: 16, duration: 0.7, stagger: 0.18, ease: "power2.out" },
        `>-0.2`,
      );
  });

  return (
    <section ref={root} data-section="mission" aria-labelledby="mission-title" className="bg-page">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 py-20 text-center max-lg:gap-4 max-lg:py-10 lg:gap-8 lg:py-28">
        <Target
          data-mission-icon
          aria-hidden
          className="size-8 stroke-[1.25] text-brand max-lg:size-7 lg:size-9"
        />
        {/* Read as one title; the per-letter spans only exist for the typing animation. */}
        <h2 id="mission-title" aria-label={title} className="type-mono-title text-fg-brand">
          {titleLines.map((line, l) => (
            <span key={l} aria-hidden className="block">
              {[...line].map((ch, i) => (
                <span key={i} data-char>
                  {ch}
                </span>
              ))}
            </span>
          ))}
        </h2>
        <div className="flex flex-col gap-5">
          {paragraphs.map((p, i) => (
            <p key={i} data-mission-text className="type-body-m text-fg-secondary lg:type-body-l">
              {p}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
