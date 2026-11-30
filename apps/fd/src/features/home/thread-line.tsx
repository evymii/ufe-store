"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { useScrollScene } from "./motion";

/**
 * Figma "Thread line (draws itself as the page scrolls)": one path per section, in the frame's
 * own 1440-wide coordinates, stretched to the section. Drawn with stroke-dashoffset tied to
 * scroll progress; under reduced motion it is simply fully drawn.
 */
const PATHS = {
  collections: {
    viewBox: "0 0 1440 866",
    d: "M1250 3C1250 143 1400 223 1330 373C1260 513 980 443 880 593C800 713 520 613 360 703C200 793 60 773 40 863",
    end: null,
  },
  shared: {
    viewBox: "0 0 1440 913",
    d: "M40 3C40 143 20 313 180 453C380 613 880 773 1160 703C1300 668 1370 753 1320 813",
    end: { cx: 1320, cy: 813 },
  },
} as const;

export function ThreadLine({
  variant,
  className,
}: {
  variant: keyof typeof PATHS;
  className?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const { viewBox, d, end } = PATHS[variant];

  useScrollScene(ref as React.RefObject<HTMLElement | null>, ({ gsap }, root) => {
    const path = root.querySelector("path");
    const section = root.closest("section");
    if (!path || !section) return;
    gsap.fromTo(
      path,
      { strokeDashoffset: 1 },
      {
        strokeDashoffset: 0,
        ease: "none",
        scrollTrigger: { trigger: section, start: "top 75%", end: "bottom 60%", scrub: true },
      },
    );
  });

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox={viewBox}
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute inset-0 size-full text-brand", className)}
    >
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        vectorEffect="non-scaling-stroke"
        className="[stroke-width:3] lg:[stroke-width:6]"
      />
      {end && <circle cx={end.cx} cy={end.cy} r={9} fill="currentColor" />}
    </svg>
  );
}
