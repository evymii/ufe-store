import { expect, test, type Page } from "@playwright/test";

/**
 * The short admin path: one page to create a product (copying an existing product's 3D setup),
 * publish it in the same step, and find it live in the store and the 3D editor.
 */

async function signIn(page: Page, path: string) {
  await page.goto(path);
  await page.waitForURL(/\/admin\/login/);
  await page.getByLabel("Username").fill("admin");
  await page.getByLabel("Password").fill(process.env.E2E_ADMIN_PASSWORD ?? "9876");
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** A 4 × 4 blue PNG standing in for a product photo. */
const PHOTO_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEElEQVQImWOQs1kFRwzEcQCeAxBBBn4SnAAAAABJRU5ErkJggg==";

/** The composer is interactive once the category chips (loaded client-side) are on screen. */
async function openComposer(page: Page) {
  await signIn(page, "/admin/products/new");
  await expect(page.getByRole("heading", { name: "New product" })).toBeVisible();
  // Chips (radiogroup) for a short list, a dropdown for a long one — both labelled "Category".
  await expect(page.locator("[aria-label='Category']").first()).toBeVisible();
}

async function pickFirstCategory(page: Page) {
  const select = page.getByRole("combobox", { name: "Category" });
  if (await select.isVisible()) await select.selectOption({ index: 1 });
  else await page.getByRole("radiogroup", { name: "Category" }).getByRole("radio").first().click();
}

test("creates, publishes and removes a product from one screen", async ({ page }) => {
  const name = `E2E Hoodie ${Date.now().toString(36)}`;
  await openComposer(page);

  // Switching the 3D editor on copies a live product's setup (and its category, price, sizes).
  const template = page.getByRole("button", { name: /^3D editor: (?!Off$)/ }).first();
  await expect(template).toBeVisible();
  await template.click();
  await expect(template).toHaveAttribute("aria-pressed", "true");

  await page.getByLabel("Name").fill(name);
  await expect(page.getByText(/\/products\/e2e-hoodie-/)).toBeVisible();
  // The live preview follows the form.
  await expect(page.getByText(name, { exact: true })).toBeVisible();

  await page.getByLabel("Price", { exact: true }).fill("99000");
  await expect(page.getByLabel("Price", { exact: true })).toHaveValue("99,000");

  // Sizes: make sure M is on, then set every size's stock at once.
  const m = page.getByRole("button", { name: "M", exact: true });
  if ((await m.getAttribute("aria-pressed")) !== "true") await m.click();
  await page.getByLabel("Stock for every size").fill("4");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByLabel("M stock", { exact: true })).toHaveValue("4");

  // Customers buy from the photos: publishing waits for one.
  const publish = page.getByRole("button", { name: "Create & publish" });
  await expect(publish).toBeDisabled();
  await page.locator("input[type=file][accept*='image/png']").setInputFiles({
    name: "front.png",
    mimeType: "image/png",
    buffer: Buffer.from(PHOTO_PNG, "base64"),
  });
  await publish.click();
  await page.waitForURL(/\/admin\/products\/(?!new)[^/]+$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Up to date").filter({ visible: true })).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Checklist" }).getByText(/3D customisation v\d+ live/),
  ).toBeVisible();

  // The 3D tab shares the header; nothing is pending.
  await page.getByRole("link", { name: "3D customisation" }).first().click();
  await expect(page.getByRole("heading", { name: "Colour zones" })).toBeVisible();
  await expect(page.getByText("Up to date").filter({ visible: true })).toBeVisible();

  // Customers see it in the store.
  const slug = new URL(
    (await page.getByRole("link", { name: /View in store/ }).getAttribute("href"))!,
    page.url(),
  ).pathname;
  const store = await page.context().newPage();
  await store.goto(slug);
  await expect(store.getByRole("heading", { name })).toBeVisible();
  // The product page sells from the photo; the editor is a separate, optional link.
  await expect(store.getByRole("img", { name })).toBeVisible();
  await expect(store.locator("canvas")).toHaveCount(0);
  await expect(store.getByRole("link", { name: /Засварлагч дээр нээх/ })).toHaveAttribute(
    "href",
    /^\/editor\//,
  );
  await store.close();

  // Clean up so repeated runs don't fill the catalogue.
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete product" }).click();
  await expect(page.getByRole("heading", { name: "Products", level: 1 })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
});

test("a draft shows what is missing before it can be published", async ({ page }) => {
  const name = `E2E Draft ${Date.now().toString(36)}`;
  await openComposer(page);
  await page.getByLabel("Name").fill(name);
  await pickFirstCategory(page);
  await expect(page.getByRole("button", { name: "Create & publish" })).toBeDisabled();
  await page.getByRole("button", { name: "Save as draft" }).click();

  await page.waitForURL(/\/admin\/products\/(?!new)[^/]+$/);
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();
  const checklist = page.getByRole("list", { name: "Checklist" });
  await expect(checklist.getByText("Set a price")).toBeVisible();
  await expect(checklist.getByText("Add at least one size")).toBeVisible();
  await expect(checklist.getByText(/Add at least one photo/)).toBeVisible();
  // The 3D editor is optional: not having one never blocks publishing.
  await expect(checklist.getByText(/No 3D editor — sold from the photos only/)).toBeVisible();

  // Fixing it in place enables Publish.
  await page.getByLabel("Price", { exact: true }).fill("50000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  await expect(page.getByLabel("S stock", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();
  await page.locator("#photos input[type=file]").setInputFiles({
    name: "front.png",
    mimeType: "image/png",
    buffer: Buffer.from(PHOTO_PNG, "base64"),
  });
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeEnabled();

  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete product" }).click();
  await page.waitForURL(/\/admin\/products$/);
});
