/**
 * What the scroll-story garment shows at a scroll position (docs/motion-spec.md § 2).
 *
 * `x` runs from 0 to STORY_STEPS: step i covers [i, i + 1). Within a step the garment moves
 * first and the new detail appears after it settles, so every change reads on its own:
 *
 *   1 blank, front          2 garment colour        3 chest logo (wearer's left)
 *   4 turn → left sleeve, then sleeve logo          5 turn → back, then back print
 *   6 full turn back to the front                   7 packed into a clear bag
 *
 * Pure so it can be unit-tested and evaluated every frame without React.
 */
export const STORY_STEPS = 7;

/** Steps (0-based) whose stage state other code keys off. */
export const STORY_COLOUR_STEP = 1;

export type StoryMark = "chest" | "sleeve" | "back";

export interface StagePose {
  /** Turn around the vertical axis, radians. −π/2 faces the wearer's left side to the viewer. */
  yaw: number;
  /** Fade-in (0…1) of each print. */
  marks: Record<StoryMark, number>;
  /** 0 → loose garment, 1 → pressed flat and sealed in its bag. */
  pack: number;
}

const QUARTER = Math.PI / 2;

/** 0 before `a`, 1 after `b`, eased (smoothstep) in between. */
function ease(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function stagePose(x: number): StagePose {
  return {
    // Same direction throughout: side (−90°), back (−180°), then on round to the front (−360°).
    yaw: -QUARTER * (ease(3, 3.6, x) + ease(4, 4.6, x) + 2 * ease(5, 5.8, x)),
    marks: {
      chest: ease(2.1, 2.45, x),
      sleeve: ease(3.6, 3.9, x),
      back: ease(4.6, 4.9, x),
    },
    pack: ease(6, 6.6, x),
  };
}

/**
 * What is shown without scroll motion (reduced motion): the end of step 6, the finished garment
 * from the front with every print, not yet packed.
 */
export const STORY_REST_STEP = 5;
export const STORY_REST_X = STORY_REST_STEP + 1;

/**
 * Scroll progress (0…1 of the pinned story) at which step `step` (0-based) is fully shown: late
 * in the step, after its turn and reveal have settled (every reveal ends by 0.9 of its step) and
 * before the next one starts. Used to jump to a step, e.g. on a sideways swipe.
 */
export const STEP_SETTLED = 0.92;
export const stepProgress = (step: number) =>
  (Math.min(STORY_STEPS - 1, Math.max(0, step)) + STEP_SETTLED) / STORY_STEPS;
