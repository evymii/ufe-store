import { expect, test } from "@playwright/test";

/**
 * The 3D studio on Home lists every garment: products with a 3D setup and published models
 * without a product. Any of them opens the full editor; a model without a product is design-only.
 */
test("studio garments open the editor; a model without a product is design-only", async ({
  page,
}) => {
  await page.goto("/#studio");
  const studio = page.locator("#studio");
  const garments = studio.getByRole("radiogroup", { name: "Хувцас" }).getByRole("radio");
  await expect(garments.first()).toBeVisible({ timeout: 30_000 });
  const names = await garments.allTextContents();
  expect(names.length).toBeGreaterThan(0);

  await garments.last().click();
  await studio.getByRole("link", { name: "Загвараа эхлэх" }).click();
  await page.waitForURL(/\/editor\//, { timeout: 30_000 });
  const designOnly = /\/editor\/model-/.test(page.url());
  await expect(page.getByRole("button", { name: /Өнгө/ }).first()).toBeVisible({ timeout: 30_000 });
  if (designOnly) {
    await expect(page.getByText("Захиалга удахгүй").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Сагсанд нэмэх" })).toHaveCount(0);
  }
});
