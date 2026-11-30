import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => !isMobile, "phone layout only");

test("landing (mobile): no horizontal overflow; the tab bar navigates", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Өөрийнхөөрөө бүтээ." })).toBeVisible();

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
