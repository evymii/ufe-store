"use client";

import { useEffect, useRef, useState } from "react";
import { UFE_MARK } from "@/components/layout/ufe-mark";
import { cn } from "@/lib/utils";
import { useScrollScene } from "./motion";

/**
 * Collections background detail: the UFE shield outline, drawn piece by piece as the section
 * scrolls, in the open space between the copy and the card stack. Kept quiet (light grey, 70%)
 * so it never competes with the cards.
 *
 * Laid out in real pixels from the frame's measured layout, so the mark keeps its proportions
 * at any width. Place inside the pinned frame, beside `[data-thread-copy]` and
 * `[data-thread-stack]`.
 */

/** Share of the gap between copy and cards the mark may take, and of the frame's height. */
const MARK_SHARE = { gap: 0.7, height: 0.34 } as const;
/** Below this gap (narrow desktops) the mark is left out. */
const MIN_GAP = 140;
/** Seconds the pen takes to catch up with the scroll position (smooths wheel steps). */
const SCRUB_SMOOTHING = 1;
/** Pixels between a hidden dash and the path's start, more than the round cap's radius. */
const CAP_CLEARANCE = 12;

interface Placement {
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
}

function measure(frame: HTMLElement): Placement | null {
  const copy = frame.querySelector<HTMLElement>("[data-thread-copy]");
  const stack = frame.querySelector<HTMLElement>("[data-thread-stack]");
  const w = frame.clientWidth;
  const h = frame.clientHeight;
  if (!copy || !stack || !w || !h) return null;
  const origin = frame.getBoundingClientRect();
  const copyRight = copy.getBoundingClientRect().right - origin.left;
  const stackLeft = stack.getBoundingClientRect().left - origin.left;
  const gap = stackLeft - copyRight;
  if (gap < MIN_GAP) return null;
  const scale = Math.min(
    (gap * MARK_SHARE.gap) / UFE_MARK.width,
    (h * MARK_SHARE.height) / UFE_MARK.height,
  );
  return {
    w,
    h,
    scale,
    x: copyRight + (gap - UFE_MARK.width * scale) / 2,
    y: (h - UFE_MARK.height * scale) / 2,
  };
}

export function LogoSketch({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [place, setPlace] = useState<Placement | null>(null);

  useEffect(() => {
    const frame = ref.current?.parentElement;
    if (!frame) return;
    const update = () => setPlace(measure(frame));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(frame);
    frame
      .querySelectorAll("[data-thread-copy], [data-thread-stack]")
      .forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, []);

  const key = place ? `${place.w}x${place.h}:${place.x.toFixed(1)}` : "";

  useScrollScene(
    ref as React.RefObject<HTMLElement | null>,
    ({ gsap }, root) => {
      const section = root.closest("section");
      const pieces = Array.from(root.querySelectorAll<SVGPathElement>("path"));
      if (!place || !section || !pieces.length) return;
      // On-screen lengths (the pieces are scaled; their stroke is not).
      const lengths = pieces.map((p) => p.getTotalLength() * place.scale + 1);
      pieces.forEach((p, i) =>
        gsap.set(p, {
          strokeDasharray: `${lengths[i]} ${lengths[i]! + 2 * CAP_CLEARANCE}`,
          strokeDashoffset: lengths[i]! + CAP_CLEARANCE,
        }),
      );
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top 70%",
          end: "bottom 60%",
          scrub: SCRUB_SMOOTHING,
          // Measure after the section's own pin (set up by the parent) adds its distance.
          refreshPriority: -1,
        },
      });
      // One pen: each piece's share of the scroll is its share of the outline's length.
      pieces.forEach((p, i) =>
        tl.to(p, { strokeDashoffset: 0, duration: lengths[i], ease: "none" }),
      );
    },
    [key],
  );

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox={place ? `0 0 ${place.w} ${place.h}` : undefined}
      className={cn(
        "pointer-events-none absolute inset-0 size-full fill-none stroke-current text-line-strong opacity-70 [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:6]",
        className,
      )}
    >
      {place && (
        <g transform={`translate(${place.x} ${place.y}) scale(${place.scale})`}>
          {UFE_MARK.pieces.map((d) => (
            <path key={d} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      )}
    </svg>
  );
}
