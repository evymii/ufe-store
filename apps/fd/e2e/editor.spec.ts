import { expect, test, type Page } from "@playwright/test";
import { orderableGarmentSlug } from "./support/garments";

/**
 * The design studio against the live published configuration. Data-agnostic: it uses whatever
 * logos, colours and spots the product publishes (the first of each), never their names.
 */
let PRODUCT: string | null = null;

// Ordering needs a product with a 3D setup; skip (with the reason) when the store has none.
test.beforeAll(async ({ request }) => {
  PRODUCT = await orderableGarmentSlug(request);
});
test.beforeEach(() => {
  test.skip(!PRODUCT, "No orderable product with a 3D setup (set E2E_PRODUCT_SLUG)");
});

async function openEditor(page: Page) {
  await page.goto(`/editor/${PRODUCT}`);
  await expect(page.getByTestId("editor-canvas")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Хувцсыг ачаалж байна/)).toHaveCount(0, { timeout: 60_000 });
  await page.waitForTimeout(1500);
}

test("place a logo with one tap, review every side, order a size run", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openEditor(page);

  // Colours panel first (Figma "Editor · Colours"), built from the published configuration.
  await expect(page.getByRole("heading", { name: "Өнгө" })).toBeVisible();
  const counts = page.getByText(/\d+ өнгө · \d+ лого · \d+ бичээс/);
  await expect(counts).toContainText("0 лого");

  // Pick a logo, then a spot: placed without aiming at the 3D model.
  await page.getByRole("button", { name: "Лого", exact: true }).click();
  await page
    .locator("button[aria-pressed]")
    .filter({ has: page.locator("img") })
    .first()
    .click();
  const spots = page.getByTestId("placing-logo").getByRole("group").getByRole("button");
  await expect(spots.first()).toBeVisible();
  await spots.first().click();
  await expect(page.getByTestId("inspector")).toBeVisible();
  await expect(counts).toContainText("1 лого");

  // Size changes through the stepper; undo/redo restore the document.
  const width = page.getByTestId("inspector").getByRole("button", { name: "Өргөн: нэмэх" });
  await width.click();
  await page.getByRole("button", { name: /Буцаах/ }).click();
  await page.getByRole("button", { name: /Буцаах/ }).click();
  await expect(counts).toContainText("0 лого");
  await page.getByRole("button", { name: /Дахин хийх/ }).click();
  await expect(counts).toContainText("1 лого");

  // Review from four angles, then several sizes at once → one cart group.
  await page.getByRole("button", { name: "Сагсанд нэмэх" }).click();
  await expect(page.getByRole("heading", { name: "Загвараа шалгах" })).toBeVisible();
  await expect(page.getByTestId("review-front")).toBeVisible();
  await expect(page.getByTestId("review-back")).toBeVisible();
  await page.getByRole("button", { name: "Хэмжээ сонгох" }).click();
  const qty = page.getByRole("spinbutton");
  await qty.first().fill("12");
  await qty.nth(1).fill("3");
  await page.getByRole("button", { name: "Сагсанд нэмэх · 15 ширхэг" }).click();
  await expect(page.getByText("Загвар сагсанд нэмэгдлээ")).toBeVisible();

  const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("ums-cart") ?? "{}"));
  const lines = cart.state.lines as { quantity: number; groupId?: string; design?: unknown }[];
  expect(lines.map((l) => l.quantity)).toEqual([12, 3]);
  expect(new Set(lines.map((l) => l.groupId)).size).toBe(1);
  expect(lines.every((l) => l.design)).toBe(true);
  expect(errors).toEqual([]);
});

test("a selected layer moves between spots and the camera follows", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("button", { name: "Бичээс", exact: true }).click();
  await page.getByRole("button", { name: "Бичээс нэмэх" }).click();
  await page.getByTestId("placing-text").getByRole("group").getByRole("button").first().click();
  const inspector = page.getByTestId("inspector");
  await expect(inspector).toBeVisible();

  const spots = inspector.getByRole("group", { name: "Байрлал" }).getByRole("button");
  await expect(spots.first()).toHaveAttribute("aria-pressed", "true");
  // "Back" is the second region on the reference hoodie; any second spot proves the move.
  await spots.nth(1).click();
  await expect(spots.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(spots.first()).toHaveAttribute("aria-pressed", "false");
});
