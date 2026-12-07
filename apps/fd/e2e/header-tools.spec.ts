import { expect, test } from "@playwright/test";

/**
 * The header's icons on whatever the shop lists (data-agnostic): search shows live results and
 * opens the shop; the heart saves products to Хадгалсан бараа with a count; the cart counts pieces.
 */
test("search panel: live results, Enter opens them in the shop", async ({ page }) => {
  await page.goto("/shop");
  const grid = page.getByTestId("product-grid");
  const firstName = (await grid.locator("span.type-label-l").first().innerText()).trim();
  const word = firstName.split(/\s+/)[0]!;

  await page.getByRole("button", { name: "Хайх (/)" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "Бүх бараа" })).toBeVisible(); // categories first
  await dialog.getByRole("searchbox").fill(word);
  await expect(dialog.getByRole("link", { name: new RegExp(firstName) })).toBeVisible({
    timeout: 15_000,
  });
  await dialog.getByRole("searchbox").press("Enter");
  await expect(page).toHaveURL(new RegExp(`/shop\\?q=${encodeURIComponent(word)}`));
  await expect(page.getByRole("textbox", { name: "Бараа хайх" })).toHaveValue(word);

  // "/" opens it from anywhere outside a text field; nothing found says so.
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("/");
  await page.getByRole("dialog").getByRole("searchbox").fill("zzqqxx-none");
  await expect(page.getByRole("dialog")).toContainText("олдсонгүй", { timeout: 15_000 });
});

test("heart saves to Хадгалсан бараа; header counts saved products and cart pieces", async ({
  page,
}) => {
  await page.goto("/shop");
  const card = page.getByTestId("product-grid").locator("> div").first();
  const name = (await card.locator("span.type-label-l").innerText()).trim();
  const savedLink = page.getByRole("banner").getByRole("link", { name: /^Хадгалсан бараа/ });
  await expect(savedLink).toHaveAttribute("aria-label", "Хадгалсан бараа");

  await card.getByRole("button", { name: `${name}: хадгалах` }).click();
  await expect(savedLink).toHaveAttribute("aria-label", "Хадгалсан бараа, 1");
  await savedLink.click();
  await expect(page).toHaveURL(/\/saved$/);
  await expect(page.getByRole("heading", { level: 1, name: "Хадгалсан бараа" })).toBeVisible();
  const savedCard = page.getByRole("listitem").filter({ hasText: name });
  await expect(savedCard).toBeVisible({ timeout: 15_000 });

  // Survives a reload (kept in this browser), and unsaving empties the page.
  await page.reload();
  await expect(savedCard).toBeVisible({ timeout: 15_000 });
  await savedCard.getByRole("button", { name: `${name}: хадгалснаас хасах` }).click();
  await expect(page.getByRole("heading", { name: "Хадгалсан бараа алга" })).toBeVisible();
  await expect(savedLink).toHaveAttribute("aria-label", "Хадгалсан бараа");

  // The product page has the heart too, next to "add to cart"; adding counts in the cart icon.
  await page.goto("/shop");
  await page.getByTestId("product-grid").getByRole("link", { name }).first().click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: `${name}: хадгалах` }).click();
  await expect(savedLink).toHaveAttribute("aria-label", "Хадгалсан бараа, 1");
  const size = page
    .getByRole("button", { pressed: false })
    .filter({ hasText: /^(XS|S|M|L|XL|2XL|XXL)/ });
  await size.and(page.locator(":enabled")).first().click();
  await page.getByRole("button", { name: /Сагсанд нэмэх/ }).click();
  await expect(page.getByRole("link", { name: "Сагс, 1 бараа" }).first()).toBeAttached();
});
