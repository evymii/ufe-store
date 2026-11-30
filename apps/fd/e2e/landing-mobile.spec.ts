import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => !isMobile, "phone layout only");

test("landing (mobile): no horizontal overflow; menu navigates", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("radio", { name: "Classic Hoodie" })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("navigation", { name: "Mobile" });
  await expect(menu).toBeVisible();
  await menu.getByRole("link", { name: "Hoodies" }).click();
  await expect(page).toHaveURL(/\/shop\?category=hoodies/);
  await expect(menu).toBeHidden();
});
