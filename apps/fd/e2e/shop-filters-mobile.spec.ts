import { expect, test } from "@playwright/test";

/** Shop filters against the live catalogue (data-agnostic: first colour / size offered). Runs in both the desktop and the mobile project (bottom sheet). */
test("filters by colour and size, keeps them in the URL and clears them", async ({
  page,
  isMobile,
}) => {
  await page.goto("/shop");
  const grid = page.getByTestId("product-grid");
  await expect(grid.locator("a").first()).toBeVisible({ timeout: 30_000 });

  if (isMobile) await page.getByRole("button", { name: /Шүүлтүүр/ }).click();
  const panel = isMobile
    ? page.getByRole("dialog")
    : page.getByRole("complementary", { name: "Шүүлтүүр" });
  // Colours come from products' 3D setups; a catalogue without any has no colour filter.
  await expect(panel.getByRole("group", { name: "Хэмжээ" })).toBeVisible({ timeout: 30_000 });
  test.skip(
    (await panel.getByRole("group", { name: "Өнгө" }).count()) === 0,
    "no product offers garment colours",
  );
  const color = panel.getByRole("group", { name: "Өнгө" }).getByRole("checkbox").first();
  await color.click();
  await expect(page).toHaveURL(/colors=/);
  const size = panel.getByRole("group", { name: "Хэмжээ" }).getByRole("button").first();
  await size.click();
  await expect(page).toHaveURL(/sizes=/);
  if (isMobile) await page.getByRole("button", { name: /бараа харах/ }).click();

  // The filtered result still has products, and active filters show as removable chips.
  await expect(grid.locator("a").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /шүүлтүүрийг хасах/ })).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole("button", { name: /шүүлтүүрийг хасах/ })).toHaveCount(2);

  await page.getByRole("button", { name: "Шүүлтүүр цэвэрлэх" }).first().click();
  await expect(page).not.toHaveURL(/colors=|sizes=/);
});
