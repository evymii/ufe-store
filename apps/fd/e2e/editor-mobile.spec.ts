import { expect, test } from "@playwright/test";

test("editor is usable on a phone-sized viewport", async ({ page }) => {
  await page.goto(`/editor/${process.env.E2E_PRODUCT_SLUG ?? "northbridge-classic-hoodie"}`);
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Logos" }).click();
  await page.getByRole("button", { name: /NU Monogram/ }).click();
  const box = (await page.locator("canvas").first().boundingBox())!;
  await page.waitForTimeout(2000);
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45); // clear of drawstrings
  await expect(page.getByText(/1\/\d+ layers/)).toBeVisible();
  // Selected layer opens the inspector in the bottom panel.
  await expect(page.getByText("Width")).toBeVisible();
});
