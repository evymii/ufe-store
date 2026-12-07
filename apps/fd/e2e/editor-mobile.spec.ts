import { expect, test } from "@playwright/test";
import { orderableGarmentSlug } from "./support/garments";

/** Figma "Editor · Mobile": tool tab bar, bottom sheet, price bar with "Сагсанд нэмэх". */
test("editor is usable on a phone-sized viewport", async ({ page, request }) => {
  const slug = await orderableGarmentSlug(request);
  test.skip(!slug, "No orderable product with a 3D setup (set E2E_PRODUCT_SLUG)");
  await page.goto(`/editor/${slug}`);
  await expect(page.getByTestId("editor-canvas")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Хувцсыг ачаалж байна/)).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByTestId("editor-price")).toContainText("₮");

  await page.getByRole("button", { name: "Лого", exact: true }).click();
  await page
    .locator("button[aria-pressed]")
    .filter({ has: page.locator("img") })
    .first()
    .click();
  await page.waitForTimeout(1500);
  await page.getByTestId("placing-logo").getByRole("group").getByRole("button").first().click();

  // The selected layer opens the inspector in the bottom sheet.
  const inspector = page.getByTestId("inspector");
  await expect(inspector).toBeVisible();
  await expect(inspector.getByText("Өргөн")).toBeVisible();
  await inspector.getByRole("button", { name: "Хаах" }).click();
  await expect(inspector).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Сагсанд нэмэх" })).toBeVisible();
});
