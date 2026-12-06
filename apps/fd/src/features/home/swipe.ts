"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Horizontal travel that counts as a swipe (pointer drag or trackpad). */
const SWIPE_PX = 48;
const WHEEL_PX = 40;
/** Trackpad swipes keep sending inertial wheel events; ignore them until the gesture settles. */
const WHEEL_SETTLE_MS = 220;

/**
 * Sideways gestures on `ref`: a two-finger trackpad swipe, a mouse drag or a touch swipe calls
 * `onSwipe(1)` for "next" (content moves left) and `onSwipe(-1)` for "previous". Vertical
 * scrolling stays with the browser — give the element `touch-pan-y` so a sideways finger reaches
 * the page instead of panning. While `active()` returns false the gestures are left alone
 * (including the browser's swipe-to-go-back).
 */
export function useHorizontalSwipe(
  ref: RefObject<HTMLElement | null>,
  onSwipe: (direction: 1 | -1) => void,
  active: () => boolean = () => true,
) {
  // Latest callbacks without re-binding listeners every render.
  const handlers = useRef({ onSwipe, active });
  useEffect(() => {
    handlers.current = { onSwipe, active };
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Trackpad. Non-passive so the browser's swipe-to-go-back does not fire meanwhile.
    let travel = 0;
    let settledAt = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !handlers.current.active()) return;
      e.preventDefault();
      const now = performance.now();
      if (now < settledAt) {
        settledAt = now + WHEEL_SETTLE_MS;
        return;
      }
      travel += e.deltaX;
      if (Math.abs(travel) >= WHEEL_PX) {
        handlers.current.onSwipe(travel > 0 ? 1 : -1);
        travel = 0;
        settledAt = now + WHEEL_SETTLE_MS;
      }
    };

    // Mouse drag / touch swipe; links and buttons keep their clicks.
    let drag: { x: number; y: number; id: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest("a, button, input, label")) return;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onUp = (e: PointerEvent) => {
      const start = drag;
      drag = null;
      if (!start || start.id !== e.pointerId || !handlers.current.active()) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5)
        handlers.current.onSwipe(dx < 0 ? 1 : -1);
    };
    const onCancel = () => (drag = null);

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
    };
  }, [ref]);
}
