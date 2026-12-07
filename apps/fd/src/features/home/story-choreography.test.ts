import { describe, expect, it } from "vitest";
import { STORY_REST_X, STORY_STEPS, stagePose, stepProgress } from "./story-choreography";

/** Whole degrees; `+ 0` folds −0 into 0. */
const deg = (rad: number) => Math.round((rad * 180) / Math.PI) + 0;

describe("stagePose", () => {
  it("starts blank, facing front, with no prints and no bag", () => {
    const p = stagePose(0);
    expect(deg(p.yaw)).toBe(0);
    expect(p.marks).toEqual({ chest: 0, sleeve: 0, back: 0 });
    expect(p.pack).toBe(0);
  });

  it("adds the chest logo on step 3 while still facing front", () => {
    expect(stagePose(2.05).marks.chest).toBe(0);
    const p = stagePose(2.9);
    expect(p.marks.chest).toBe(1);
    expect(deg(p.yaw)).toBe(0);
  });

  it("turns to the left sleeve on step 4, then shows the sleeve logo", () => {
    expect(stagePose(3.5).marks.sleeve).toBe(0);
    const p = stagePose(3.95);
    expect(deg(p.yaw)).toBe(-90);
    expect(p.marks.sleeve).toBe(1);
  });

  it("shows the back with its print on step 5", () => {
    const p = stagePose(4.95);
    expect(deg(p.yaw)).toBe(-180);
    expect(p.marks.back).toBe(1);
  });

  it("turns on round to the front on step 6 and packs on step 7", () => {
    expect(deg(stagePose(5.9).yaw)).toBe(-360);
    expect(stagePose(5.9).pack).toBe(0);
    expect(stagePose(STORY_STEPS).pack).toBe(1);
  });

  it("only ever turns one way (no back-and-forth while scrolling down)", () => {
    let last = 0;
    for (let x = 0; x <= STORY_STEPS; x += 0.01) {
      const { yaw } = stagePose(x);
      expect(yaw).toBeLessThanOrEqual(last + 1e-9);
      last = yaw;
    }
  });

  it("rests on the finished garment, front on, unpacked", () => {
    const p = stagePose(STORY_REST_X);
    expect(Math.abs(deg(p.yaw) % 360)).toBe(0);
    expect(p.marks).toEqual({ chest: 1, sleeve: 1, back: 1 });
    expect(p.pack).toBe(0);
  });
});

describe("stepProgress", () => {
  it("lands inside each step once its turn and reveal have settled", () => {
    for (let step = 0; step < STORY_STEPS; step++) {
      const x = stepProgress(step) * STORY_STEPS;
      expect(Math.floor(x)).toBe(step); // still this step
      // Nothing is still moving: a little further on looks the same.
      expect(stagePose(x)).toEqual(stagePose(Math.min(x + 0.05, step + 0.999)));
    }
  });

  it("clamps to the first and last step", () => {
    expect(stepProgress(-3)).toBe(stepProgress(0));
    expect(stepProgress(99)).toBe(stepProgress(STORY_STEPS - 1));
  });
});
