import { expect, test } from "@playwright/test";

test("landing: pick garment + colour in the hero, carry both into the studio", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  // Garments and colours come from the API.
  await page.getByRole("radio", { name: "Classic Hoodie" }).click();
  await expect(page.getByRole("radio", { name: "Classic Hoodie" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("radio", { name: "Navy" }).click();
  await expect(page.getByText("— Navy")).toBeVisible();
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 60_000 });

  const cta = page.getByRole("link", { name: /Design your hoodie/ });
  await expect(cta).toHaveAttribute("href", /\/editor\/northbridge-classic-hoodie\?color=/);
  await cta.click();

  await expect(page).toHaveURL(/\/editor\/northbridge-classic-hoodie\?color=/);
  await expect(page.getByText(/Loading garment/)).toHaveCount(0, { timeout: 60_000 });
  // The body zone (first colour group) starts in the colour picked on the home page.
  await expect(page.getByRole("radio", { name: "Navy" }).first()).toHaveAttribute(
    "aria-checked",
    "true",
    { timeout: 30_000 },
  );
  expect(errors).toEqual([]);
});

test("landing: categories link to the filtered shop; order tracking opens the lookup", async ({
  page,
}) => {
  // Scroll-triggered reveals move the cards while Playwright clicks; real visitors never race them.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator('main a[href="/shop?category=t-shirts"]').click();
  await expect(page).toHaveURL(/\/shop\?category=t-shirts/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("T-Shirts");

  await page.goto("/");
  await page.getByLabel("Order number").fill("nb-test0000");
  await page.getByRole("button", { name: "Track order" }).click();
  await expect(page).toHaveURL(/\/orders\/NB-TEST0000$/);
});

test("store is Mongolian and branded UFE Store", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "mn");
  await expect(page).toHaveTitle(/UFE Store/);
  await expect(page.getByRole("link", { name: "UFE Store нүүр хуудас" })).toBeVisible();
});
