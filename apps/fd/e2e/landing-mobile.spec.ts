import { expect, test } from "@playwright/test";
import { expectNothingPinned, expectPinnedStates } from "./support/pinned-section";

test.skip(({ isMobile }) => !isMobile, "phone layout only");

test("landing (mobile): no horizontal overflow; the tab bar navigates", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "UFE Store" })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // Figma "Tab bar/Mobile" replaces the hamburger menu.
  const tabs = page.getByRole("navigation", { name: "Үндсэн цэс" }).last();
  await expect(tabs.getByRole("link", { name: "Нүүр" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Дэлгүүр" }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(tabs.getByRole("link", { name: "Дэлгүүр" })).toHaveAttribute("aria-current", "page");
});

test("landing (mobile): “Start designing” plays the page change into the studio", async ({
  page,
}) => {
  await page.goto("/");
  const studio = page.locator("#studio");
  const cta = studio.getByRole("link", { name: "Загвараа эхлэх" });
  // Pinned scenes above add scroll distance once motion loads, so scroll until we arrive.
  await expect(async () => {
    await cta.scrollIntoViewIfNeeded();
    await expect(studio.locator("canvas").first()).toBeAttached({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  // The button sits below the garment on phones: the garment is held centred over the panel.
  await cta.click();
  const overlay = page.locator("[data-studio-overlay]");
  await expect(overlay.getByText("Студи нээгдэж байна")).toBeVisible();
  await expect(overlay.locator("[data-snapshot]")).toBeInViewport();
  await expect(page).toHaveURL(/\/editor\//);
  await expect(overlay).toHaveCount(0, { timeout: 15_000 });
});

// docs/motion-spec.md § 5 · Collections card stack on phones, verified as § 13 asks.
test("collections (mobile): the pinned stack brings cards 1→4 in and back", async ({ page }) => {
  await page.goto("/");
  const section = page.locator('[data-section="collections"]');
  // Pinned scenes above add scroll distance once motion loads, so scroll until we arrive.
  await expect(async () => {
    await section.scrollIntoViewIfNeeded();
    await expect(section.locator(".pin-spacer")).toBeAttached({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  // Pin length on phones is +=240% (0.8 viewport per transition).
  const range = await expectPinnedStates(page, section, "data-card", ["1", "2", "3", "3", "4"]);
  expect(range.length).toBeCloseTo(2.4 * page.viewportSize()!.height, -1);
  // The index is a horizontal row above the card.
  const names = section.getByRole("list", { name: "Цуглуулгын жагсаалт" }).getByRole("listitem");
  const [first, second] = await Promise.all([
    names.nth(0).boundingBox(),
    names.nth(1).boundingBox(),
  ]);
  expect(first!.y).toBe(second!.y);
});

test("collections (mobile, reduced motion): no pin; cards in a vertical list", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const section = page.locator('[data-section="collections"]');
  await section.scrollIntoViewIfNeeded();
  await expectNothingPinned(page);
  const cards = section.getByRole("link", { name: /нээх$/ });
  await expect(cards).toHaveCount(4);
  const [a, b] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
  expect(a!.x).toBe(b!.x);
  expect(b!.y).toBeGreaterThan(a!.y);
});
