import { expect, test } from "@playwright/test";

test("landing: pick garment + colour in “Your turn”, carry both into the studio", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");

  // Garments and colours come from the published configuration.
  const studio = page.locator("#studio");
  await studio.scrollIntoViewIfNeeded();
  const hoodie = studio.getByRole("radio", { name: /Hoodie/ });
  await hoodie.click();
  await expect(hoodie).toHaveAttribute("aria-checked", "true");
  await studio.getByRole("radio", { name: "Navy" }).click();
  await expect(studio.getByText("Navy", { exact: true })).toBeVisible();
  await expect(studio.locator("canvas").first()).toBeVisible({ timeout: 60_000 });

  const cta = studio.getByRole("link", { name: "Загвараа эхлэх" });
  await expect(cta).toHaveAttribute("href", /\/editor\/.*hoodie\?color=/);
  await cta.click();
  await expect(page).toHaveURL(/\/editor\/.*hoodie\?color=/);
  await expect(page.getByText(/Loading garment/)).toHaveCount(0, { timeout: 60_000 });
  // The body zone (first colour group) starts in the colour picked on the home page.
  await expect(page.getByRole("radio", { name: "Navy" }).first()).toHaveAttribute(
    "aria-checked",
    "true",
    { timeout: 30_000 },
  );
  expect(errors).toEqual([]);
});

test("landing: the scroll story pins and advances through its 7 steps", async ({ page }) => {
  await page.goto("/");
  const story = page.locator("#story");
  const progress = story.getByRole("progressbar").first();
  await story.scrollIntoViewIfNeeded();
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  await expect(story.getByRole("heading", { name: "Цорын ганц албан ёсны дэлгүүр" })).toBeVisible();

  // Scroll through the pinned distance: the last step shows and the bar is full.
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 500);
  await expect(progress).toHaveAttribute("aria-valuenow", "7", { timeout: 10_000 });
  await expect(story.getByRole("heading", { name: "Хүссэн бараа чинь алга уу?" })).toBeVisible();
});

test("landing (reduced motion): every story step is listed without pinning", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const story = page.locator("#story");
  await expect(story.getByRole("heading", { level: 3 })).toHaveCount(7);
  await expect(story.getByRole("progressbar")).toHaveCount(0);
});

test("landing: collections open the filtered shop; order check reports unknown orders", async ({
  page,
}) => {
  // Reduced motion: collection cards are listed (no pinned stack) so they can be clicked directly.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("link", { name: "T-Shirts нээх" }).click();
  await expect(page).toHaveURL(/\/shop\?category=t-shirts/);

  await page.goto("/#track-order");
  const form = page.locator("#track-order");
  await form.getByLabel("Захиалгын дугаар").fill("UFE-NOPE0000");
  await form.getByLabel("Утасны дугаар").fill("9900 0000");
  await form.getByRole("button", { name: "Шалгах" }).click();
  await expect(form.getByRole("alert")).toContainText("олдсонгүй");
});

test("store is Mongolian and branded UFE Store", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "mn");
  await expect(page).toHaveTitle(/UFE Store/);
  await expect(page.getByRole("link", { name: "UFE Store нүүр хуудас" })).toBeVisible();
});
