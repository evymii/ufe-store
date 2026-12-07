"use client";

import { startTransition, useEffect, useLayoutEffect, useRef, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { create } from "zustand";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { ThreadLine } from "./thread-line";
import { useReducedMotion } from "@/features/home/motion";

/**
 * Figma motion storyboard 3 · "Page change: Home to Editor". Pressing "Загвараа эхлэх" raises a
 * blue panel from the bottom while the garment stays in place, so the Editor feels like the same
 * space.
 *
 * The overlay is mounted at the app root, so it survives the route change. On click the live
 * garment is captured (the preview canvas keeps its drawing buffer) and held in the overlay:
 * A → B the panel rises behind it, the editor route opens underneath, and once the editor is on
 * screen the garment glides onto the editor stage and the overlay fades away (B → C).
 * GSAP drives it in every browser. Reduced motion skips it and navigates directly.
 */

interface GarmentSnapshot {
  src: string;
  top: number;
  left: number;
  width: number;
  height: number;
  /** False when the garment was off screen at click time (e.g. phones): it fades in centred. */
  inPlace: boolean;
}

interface StudioTransition {
  /** Editor URL being opened, or null when idle. */
  href: string | null;
  /** Path the transition started from; the reveal waits until we have left it. */
  from: string | null;
  garment: GarmentSnapshot | null;
  /** Set by the editor once its workspace (or error state) is on screen. */
  ready: boolean;
}

const IDLE: StudioTransition = { href: null, from: null, garment: null, ready: false };
const useStudioTransition = create<StudioTransition>(() => IDLE);

/** Longest the overlay may stay up after the route changed, if the editor never signals. */
const REVEAL_TIMEOUT_MS = 4000;
/** Panel top edge as a share of the viewport (Figma frame B: 251 / 721). */
const PANEL_TOP = 0.35;
const GARMENT_ATTR = "data-studio-garment";
const TARGET_ATTR = "data-studio-target";

/** Marks the element that holds the home garment canvas. */
export const studioGarmentProps = { [GARMENT_ATTR]: "" } as const;
/** Marks where the garment sits in the editor (the held garment glides there). */
export const studioTargetProps = { [TARGET_ATTR]: "" } as const;

/** Called by the editor: lifts the overlay once `when` is true. */
export function useSignalStudioReady(when: boolean) {
  useEffect(() => {
    if (when && useStudioTransition.getState().href) useStudioTransition.setState({ ready: true });
  }, [when]);
}

function snapshotGarment(): GarmentSnapshot | null {
  const canvas = document.querySelector<HTMLCanvasElement>(`[${GARMENT_ATTR}] canvas`);
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  let src: string;
  try {
    src = canvas.toDataURL("image/png");
  } catch {
    return null;
  }
  const vh = window.innerHeight;
  const visible = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) / r.height;
  if (visible > 0.8) {
    return { src, top: r.top, left: r.left, width: r.width, height: r.height, inPlace: true };
  }
  // Off screen: show it standing on the panel's top edge, as in frame B.
  const height = Math.min(r.height, vh * 0.6);
  const width = (r.width * height) / r.height;
  return {
    src,
    top: vh * PANEL_TOP - height * 0.3,
    left: (window.innerWidth - width) / 2,
    width,
    height,
    inPlace: false,
  };
}

/** A link into the editor that plays the page change. Behaves like a plain Link otherwise. */
export function StudioLink({
  href,
  onNavigate,
  ...props
}: ComponentProps<typeof Link> & { href: string }) {
  const reduced = useReducedMotion();
  const pathname = usePathname();
  return (
    <Link
      href={href}
      {...props}
      onNavigate={(e) => {
        onNavigate?.(e);
        if (reduced || useStudioTransition.getState().href) return;
        e.preventDefault();
        useStudioTransition.setState({ ...IDLE, href, from: pathname, garment: snapshotGarment() });
      }}
    />
  );
}

/** Mounted once at the app root. */
export function StudioTransitionOverlay() {
  const router = useRouter();
  const pathname = usePathname();
  const { href, from, garment, ready } = useStudioTransition();
  const root = useRef<HTMLDivElement>(null);
  const left = href !== null && pathname !== from;

  // A → B: the panel rises behind the held garment, then the editor route opens underneath.
  useLayoutEffect(() => {
    const el = root.current;
    if (!href || !el) return;
    let cancelled = false;
    let kill = () => {};
    // Start loading the editor route while the panel rises.
    router.prefetch(href);
    void import("gsap").then(({ gsap }) => {
      if (cancelled) return;
      const ctx = gsap.context(() => {
        const tl = gsap
          .timeline({ onComplete: () => startTransition(() => router.push(href)) })
          .fromTo("[data-backdrop]", { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "none" })
          .fromTo(
            "[data-panel]",
            { yPercent: 100 },
            { yPercent: 0, duration: 0.75, ease: "power3.out" },
            0.05,
          )
          .fromTo(
            "[data-panel] path",
            // From the line's measured length (thread-line.tsx): fully hidden → fully drawn.
            { strokeDashoffset: (_: number, el: SVGPathElement) => Number(el.dataset.length ?? 0) },
            { strokeDashoffset: 0, duration: 0.7, ease: "power2.out" },
            0.3,
          )
          .fromTo("[data-label]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3 }, 0.6);
        if (garment && !garment.inPlace) {
          tl.fromTo(
            "[data-snapshot]",
            { opacity: 0, y: 24 },
            { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" },
            0.2,
          );
        }
      }, el);
      kill = () => ctx.kill();
    });
    return () => {
      cancelled = true;
      kill();
    };
  }, [href, garment, router]);

  // B → C: once the editor is on screen, the garment glides onto its stage and the overlay lifts.
  useEffect(() => {
    const el = root.current;
    if (!left || !el) return;
    let cancelled = false;
    let kill = () => {};
    const reveal = () =>
      void import("gsap").then(({ gsap }) => {
        if (cancelled) return;
        const tl = gsap.timeline({ onComplete: () => useStudioTransition.setState(IDLE) });
        const img = el.querySelector<HTMLElement>("[data-snapshot]");
        const target = document.querySelector(`[${TARGET_ATTR}]`)?.getBoundingClientRect();
        // Both cameras frame the garment to the canvas height, so after the glide the picture
        // covers the live garment and the fade below swaps one for the other in place.
        if (img && target && garment) {
          tl.to(img, {
            x: target.left + target.width / 2 - (garment.left + garment.width / 2),
            y: target.top + target.height / 2 - (garment.top + garment.height / 2),
            scale: target.height / garment.height,
            duration: 0.6,
            ease: "power3.inOut",
          });
        }
        tl.to(el, { opacity: 0, duration: 0.4, ease: "power1.out" });
        kill = () => tl.kill();
      });
    const timer = window.setTimeout(reveal, ready ? 0 : REVEAL_TIMEOUT_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      kill();
    };
  }, [left, ready, garment]);

  if (!href) return null;

  return (
    <div
      ref={root}
      role="status"
      aria-live="polite"
      data-studio-overlay
      className="fixed inset-0 z-50 overflow-hidden"
    >
      <div data-backdrop className="absolute inset-0 bg-canvas opacity-0">
        {/* Full-height layer so the thread crosses the panel's top edge as in the frame. */}
        <div data-panel className="absolute inset-0">
          <div
            className="absolute inset-x-0 bottom-0 bg-brand"
            style={{ top: `${PANEL_TOP * 100}%` }}
          />
          <ThreadLine className="text-fg-inverse" />
          <p
            data-label
            className="type-label-m absolute inset-x-0 bottom-10 text-center text-fg-inverse"
          >
            {t.home.yourTurn.opening}
          </p>
        </div>
      </div>
      {garment && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          data-snapshot
          src={garment.src}
          alt=""
          style={{
            top: garment.top,
            left: garment.left,
            width: garment.width,
            height: garment.height,
          }}
          className={cn("absolute object-contain", !garment.inPlace && "opacity-0")}
        />
      )}
    </div>
  );
}
