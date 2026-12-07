import { expect, type Locator, type Page } from "@playwright/test";

/**
 * docs/motion-spec.md § 13: drive a pinned section by scroll position and read back the state it
 * exposes as a data attribute.
 */
export interface PinRange {
  /** Scroll position where the pin starts. */
  start: number;
  /** Scroll distance the pin consumes. */
  length: number;
}

/** Waits for ScrollTrigger to wrap the section's pin, then measures where it starts and ends. */
export async function pinRange(section: Locator): Promise<PinRange> {
  const spacer = section.locator(".pin-spacer");
  await expect(spacer).toBeAttached({ timeout: 15_000 });
  return section.evaluate((s) => {
    const spacer = s.querySelector<HTMLElement>(".pin-spacer")!;
    const pin = spacer.firstElementChild as HTMLElement;
    const header = document.querySelector("header")?.offsetHeight ?? 0;
    return {
      start: spacer.getBoundingClientRect().top + window.scrollY - header,
      length: spacer.offsetHeight - pin.offsetHeight,
    };
  });
}

export async function scrollToProgress(page: Page, range: PinRange, p: number) {
  // Land just inside the range ends so rounding never puts us outside the pin.
  const y = range.start + Math.min(Math.max(p, 0.002), 0.998) * range.length;
  await page.evaluate((y) => window.scrollTo(0, y), y);
}

/**
 * Scrolls to the start, then 25 %, 50 %, 75 % and 100 % of the pin, asserting `attr` at each
 * point, then scrolls back to the start and asserts the first state again.
 */
export async function expectPinnedStates(
  page: Page,
  section: Locator,
  attr: string,
  expected: [string, string, string, string, string],
) {
  const range = await pinRange(section);
  const points = [0, 0.25, 0.5, 0.75, 1];
  for (const [i, p] of points.entries()) {
    await scrollToProgress(page, range, p);
    await expect(section, `${attr} at ${p * 100}%`).toHaveAttribute(attr, expected[i]!);
  }
  await scrollToProgress(page, range, 0);
  await expect(section, `${attr} back at the start`).toHaveAttribute(attr, expected[0]);
  return range;
}

/** Reduced motion: nothing on the page is pinned (no ScrollTrigger spacer, no fixed scene). */
export async function expectNothingPinned(page: Page) {
  await expect(page.locator(".pin-spacer")).toHaveCount(0);
  const pinned = await page
    .locator("[data-pin]")
    .evaluateAll((els) => els.filter((el) => getComputedStyle(el).position === "fixed").length);
  expect(pinned).toBe(0);
}
