import { expect, test, type Page } from "@playwright/test";

const PRODUCT = process.env.E2E_PRODUCT_SLUG ?? "northbridge-classic-hoodie";

async function canvasPoint(page: Page, fx: number, fy: number) {
  const box = (await page.locator("canvas").first().boundingBox())!;
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

async function waitForGarment(page: Page) {
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Loading garment/)).toHaveCount(0, { timeout: 60_000 });
  await page.waitForTimeout(1500);
}

test("storefront → product → 3D editor → save → reopen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/shop");
  await page
    .getByRole("link", { name: /Northbridge Classic Hoodie/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Northbridge Classic Hoodie");
  await page.getByRole("link", { name: /Customise this/ }).click();
  await expect(page).toHaveURL(new RegExp(`/editor/${PRODUCT}`));
  await waitForGarment(page);

  // Options are generated from the published configuration.
  await expect(page.getByRole("radio", { name: "Crimson" }).first()).toBeVisible();
  await page.getByRole("radio", { name: "Crimson" }).first().click();

  await page.getByRole("button", { name: "Logos" }).first().click();
  await page.getByRole("button", { name: /NU Monogram/ }).click();
  const p = await canvasPoint(page, 0.4, 0.45); // left chest, clear of the drawstrings
  await page.mouse.click(p.x, p.y);
  await expect(page.getByText(new RegExp("^1/\\d+ layers$"))).toBeVisible();

  // Undo / redo
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(new RegExp("^0/\\d+ layers$"))).toBeVisible();
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.getByText(new RegExp("^1/\\d+ layers$"))).toBeVisible();

  // Saving requires an account.
  await page.getByRole("button", { name: "Sign in to save" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.fill("#name", "E2E Student");
  await page.fill("#email", `e2e${Date.now()}@example.test`);
  await page.fill("#password", "Password12345");
  await page.click("button[type=submit]");
  await expect(page).toHaveURL(new RegExp(`/editor/${PRODUCT}`));
  await waitForGarment(page);

  // Unsaved local work is offered back after the round-trip.
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText(new RegExp("^1/\\d+ layers$"))).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/design=/);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.goto("/account");
  await page.getByRole("link", { name: /Edit/ }).first().click();
  await waitForGarment(page);
  await expect(page.getByText(new RegExp("^1/\\d+ layers$"))).toBeVisible();
  expect(errors).toEqual([]);
});

test("placement on non-printable parts is refused", async ({ page }) => {
  await page.goto(`/editor/${PRODUCT}`);
  await waitForGarment(page);
  await page.getByRole("button", { name: "Logos" }).first().click();
  await page.getByRole("button", { name: /University Crest/ }).click();
  const p = await canvasPoint(page, 0.5, 0.17); // inside the hood (lining) — not printable
  await page.mouse.click(p.x, p.y);
  await expect(page.getByText(/Place logos on/)).toBeVisible();
  await expect(page.getByText(/^0\/\d+ layers$/)).toBeVisible();
});

test("customers are sent to the staff sign-in instead of the admin dashboard", async ({ page }) => {
  await page.goto("/register");
  await page.fill("#name", "Not Admin");
  await page.fill("#email", `na${Date.now()}@example.test`);
  await page.fill("#password", "Password12345");
  await page.click("button[type=submit]");
  await page.waitForURL("**/account");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
});

test("guest checkout without an account, fulfilled by an admin", async ({ page, browser }) => {
  await page.goto("/products/northbridge-classic-hoodie");
  await page.getByRole("button", { name: /^M/ }).first().click();
  await page.getByRole("button", { name: /Add plain to cart/ }).click();
  await page.goto("/cart");
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.getByLabel("Full name").fill("E2E Guest");
  await page.getByLabel("Email").fill(`guest${Date.now()}@example.test`);
  await page.getByLabel("Street address").fill("1 Test Street");
  await page.getByLabel("City").fill("Northbridge");
  await page.getByLabel("Postal code").fill("12345");
  await page.getByLabel("Country").fill("United States");
  await page.getByRole("button", { name: /Place order/ }).click();
  await page.waitForURL(/\/orders\/UFE-/);
  await expect(page.getByText("Thank you — your order is in")).toBeVisible();
  const number = page.url().split("/orders/")[1]!;

  const admin = await (await browser.newContext()).newPage();
  await admin.goto("/admin/orders");
  await admin.waitForURL(/\/admin\/login/);
  await admin.getByLabel("Username").fill("admin");
  await admin.getByLabel("Password").fill(process.env.E2E_ADMIN_PASSWORD ?? "9876");
  await admin.getByRole("button", { name: "Sign in" }).click();
  await admin.getByText(number).first().click();
  await admin.getByRole("button", { name: "Mark as paid" }).click();
  await expect(admin.getByRole("button", { name: "Send to production" })).toBeVisible();
  // Cancel so repeated runs don't drain the seeded stock.
  admin.once("dialog", (d) => void d.accept());
  await admin.getByRole("button", { name: "Cancel order" }).click();
  await expect(admin.getByText("This order is closed.")).toBeVisible();
});
