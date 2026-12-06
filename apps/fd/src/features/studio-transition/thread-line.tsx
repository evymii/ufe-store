"use client";

import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Figma "Thread line" for the Home → studio page change (storyboard 3 · B): a wave stretched
 * across the panel. It starts hidden; the transition draws it by tweening `strokeDashoffset`
 * from the path's `data-length` to 0.
 */
const VIEW_BOX = { width: 1466, height: 721 };
const PATH = "M3 300C273 180 433 420 733 300C1033 180 1193 400 1463 270";
/** Samples used to measure the path's on-screen length. */
const SAMPLES = 120;

/**
 * The path's length in screen pixels. The SVG is stretched non-uniformly and its stroke is
 * non-scaling, so dashes are measured on screen: `pathLength` would undershoot on wide screens
 * and leave the line half drawn.
 */
function screenLength(svg: SVGSVGElement, path: SVGPathElement) {
  const box = svg.getBoundingClientRect();
  if (!box.width) return 0;
  const sx = box.width / VIEW_BOX.width;
  const sy = box.height / VIEW_BOX.height;
  const total = path.getTotalLength();
  let length = 0;
  let prev = path.getPointAtLength(0);
  for (let i = 1; i <= SAMPLES; i++) {
    const p = path.getPointAtLength((total * i) / SAMPLES);
    length += Math.hypot((p.x - prev.x) * sx, (p.y - prev.y) * sy);
    prev = p;
  }
  return Math.ceil(length) + 1;
}

export function ThreadLine({ className }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);

  // Hidden until drawn: one dash as long as the line, pushed off its start.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    const path = pathRef.current;
    if (!svg || !path) return;
    const length = screenLength(svg, path);
    path.dataset.length = String(length);
    path.style.strokeDasharray = `${length} ${length}`;
    path.style.strokeDashoffset = String(length);
  }, []);

  return (
    <svg
      ref={svgRef}
      aria-hidden
      viewBox={`0 0 ${VIEW_BOX.width} ${VIEW_BOX.height}`}
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    >
      <path
        ref={pathRef}
        d={PATH}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="[stroke-width:3] lg:[stroke-width:6]"
      />
    </svg>
  );
}
