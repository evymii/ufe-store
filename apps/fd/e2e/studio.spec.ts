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

test("“Загвар бүтээх” opens the studio grid; a card opens the editor on that garment", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Загвар бүтээх" }).click();
  await page.waitForURL(/\/studio$/);
  await expect(page.getByRole("heading", { level: 1, name: "Загвар бүтээх" })).toBeVisible();
  const cards = page.getByRole("link", { name: /дээр загвар бүтээх$/ });
  await expect(cards.first()).toBeVisible({ timeout: 30_000 });
  // One shared canvas draws every card's 3D garment.
  // (Home, kept alive in the background after navigating, may hold hidden canvases of its own.)
  await expect(page.locator("canvas").filter({ visible: true })).toHaveCount(1);

  const last = cards.last();
  const label = (await last.getAttribute("aria-label"))!;
  await last.click();
  await page.waitForURL(/\/editor\/.+/, { timeout: 30_000 });
  const switcher = page.getByRole("combobox", { name: "Хувцас сонгох" });
  await expect(switcher).toHaveValue(new URL(page.url()).pathname.split("/").pop()!);
  await expect(switcher.locator("option:checked")).toHaveText(
    label.replace(/ дээр загвар бүтээх$/, ""),
  );
});
