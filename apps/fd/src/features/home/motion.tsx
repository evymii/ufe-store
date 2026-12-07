"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import type { gsap as GsapType } from "gsap";
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";

export interface Motion {
  gsap: typeof GsapType;
  ScrollTrigger: typeof ScrollTriggerType;
  /** Smooth-scrolls the page (through Lenis) to an absolute scroll position. */
  scrollTo: (y: number) => void;
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * True when the visitor asked for reduced motion. The server assumes motion is allowed; every
 * animated section renders its final state in markup, so either answer is a valid first paint.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

const MotionContext = createContext<Motion | null>(null);

/**
 * Smooth scrolling (Lenis) driving GSAP ScrollTrigger, for the marketing page only. Libraries are
 * loaded lazily and skipped entirely under reduced motion, in which case sections get `null` and
 * keep their static final state.
 */
export function ScrollMotion({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [motion, setMotion] = useState<Motion | null>(null);

  useEffect(() => {
    if (reduced) return;
    let cancelled = false;
    let cleanup = () => {};
    void (async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      // Measure <body>, not <html>: the root is fixed at the viewport height (`h-full`), so Lenis
      // would never see the page grow (pinned scenes, loaded sections) and wheel scrolling would
      // stop at the height it had when it started.
      const lenis = new Lenis({ lerp: 0.12, anchors: { offset: -72 }, content: document.body });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      setMotion({ gsap, ScrollTrigger, scrollTo: (y) => lenis.scrollTo(y) });
      cleanup = () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
        setMotion(null);
      };
    })();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [reduced]);

  return <MotionContext.Provider value={motion}>{children}</MotionContext.Provider>;
}

export const useMotion = () => useContext(MotionContext);

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Runs a section's GSAP setup scoped to `scope` once motion is available, and reverts every
 * tween/ScrollTrigger it created on unmount (gsap.context). Without motion it never runs.
 */
export function useScrollScene(
  scope: RefObject<HTMLElement | null>,
  setup: (m: Motion, root: HTMLElement) => void | (() => void),
  deps: readonly unknown[] = [],
) {
  const motion = useMotion();
  const setupRef = useRef(setup);
  useIsoLayoutEffect(() => {
    setupRef.current = setup;
  });
  useIsoLayoutEffect(() => {
    const root = scope.current;
    if (!motion || !root) return;
    let dispose: void | (() => void);
    const ctx = motion.gsap.context(() => {
      dispose = setupRef.current(motion, root);
    }, root);
    return () => {
      dispose?.();
      ctx.revert();
    };
  }, [motion, scope, ...deps]);
}

/**
 * ScrollTrigger start for pinned scenes: pin just below the sticky site header, so nothing is
 * covered. Pair it with the `h-below-header` utility so the pinned scene fills the rest.
 */
export const pinBelowHeader = () => `top ${document.querySelector("header")?.offsetHeight ?? 0}`;

/** Fade-up reveal for every `[data-reveal]` inside the section (section h "simple reveals"). */
export function useReveal(scope: RefObject<HTMLElement | null>) {
  useScrollScene(scope, ({ gsap }, root) => {
    root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
      gsap.from(el, {
        y: 32,
        opacity: 0,
        duration: 0.8,
        ease: "power2.out",
        scrollTrigger: { trigger: el, start: "top 88%", once: true },
      });
    });
  });
}
