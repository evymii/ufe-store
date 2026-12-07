import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/admin";
import { orderableGarmentSlug } from "./support/garments";

/**
 * End-to-end customer journeys against the running dev stack. Data-agnostic: uses the first
 * logo / spot / sizes the product publishes, never their names.
 */
let PRODUCT = "";
test.beforeEach(async ({ request }) => {
  const slug = await orderableGarmentSlug(request);
  test.skip(!slug, "needs an orderable product with a 3D setup (or E2E_PRODUCT_SLUG)");
  PRODUCT = slug!;
});

async function openEditor(page: Page, path?: string) {
  await page.goto(path ?? `/editor/${PRODUCT}`);
  await expect(page.getByTestId("editor-canvas")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Хувцсыг ачаалж байна/)).toHaveCount(0, { timeout: 60_000 });
  await page.waitForTimeout(1500);
}

async function placeFirstLogo(page: Page) {
  await page.getByRole("button", { name: "Лого", exact: true }).click();
  await page
    .locator("button[aria-pressed]")
    .filter({ has: page.locator("img") })
    .first()
    .click();
  await page.getByTestId("placing-logo").getByRole("group").getByRole("button").first().click();
  await expect(page.getByText(/· 1 лого ·/)).toBeVisible();
}

test("a club orders one design in two sizes, pays by transfer, staff fulfil it", async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openEditor(page);
  await placeFirstLogo(page);

  await page.getByRole("button", { name: "Сагсанд нэмэх" }).click();
  await page.getByRole("button", { name: "Хэмжээ сонгох" }).click();
  const qty = page.getByRole("spinbutton");
  await qty.first().fill("2");
  await qty.nth(1).fill("1");
  await page.getByRole("button", { name: "Сагсанд нэмэх · 3 ширхэг" }).click();

  // One design, two sizes → one group in the cart.
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: /Сагс · 3 ширхэг/ })).toBeVisible();
  await expect(page.getByText(/^Загвар: /)).toHaveCount(1);
  await expect(page.getByTestId("cart-total")).toContainText("₮");
  await page.getByRole("link", { name: "Захиалга өгөх" }).click();

  await page.getByLabel("Нэр").fill("E2E Клуб");
  await page.getByLabel("Утасны дугаар").fill("99001122");
  await page.getByLabel("Имэйл").fill(`club${Date.now()}@example.test`);
  await page.getByLabel(/Анги, клуб/).fill("Санхүүгийн клуб");
  await page.getByRole("button", { name: /^Захиалга өгөх · / }).click();

  await page.waitForURL(/\/orders\/UFE-/);
  await expect(page.getByRole("heading", { name: /Баярлалаа/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Төлбөрөө шилжүүлэх" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Захиалгын явц" })).toBeVisible();
  const number = (await page.getByTestId("order-number").innerText()).trim();

  // The contact is remembered for the next checkout on this device.
  const remembered = await page.evaluate(() => localStorage.getItem("ums-contact"));
  expect(remembered).toContain("Санхүүгийн клуб");

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "/admin/orders");
  await admin.getByText(number).first().click();
  // Staff see one print job for the size run.
  await expect(admin.getByText(/one print job for 3 pieces/)).toBeVisible();
  await admin.getByRole("button", { name: "Mark as paid" }).click();
  await expect(admin.getByRole("button", { name: "Send to production" })).toBeVisible();
  // Cancel so repeated runs don't drain the stock.
  admin.once("dialog", (d) => void d.accept());
  await admin.getByRole("button", { name: "Cancel order" }).click();
  await expect(admin.getByText("This order is closed.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("saving needs an account; unsaved work survives the sign-in round-trip", async ({ page }) => {
  await openEditor(page);
  await placeFirstLogo(page);
  await page.getByRole("button", { name: "Хадгалахын тулд нэвтрэх" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.waitForURL(/\/register\?next=/);
  await expect(page.locator("#name")).toBeEditable();
  await page.fill("#name", "E2E Student");
  await page.fill("#email", `e2e${Date.now()}@example.test`);
  await page.fill("#password", "Password12345");
  await page.click("button[type=submit]");
  await expect(page).toHaveURL(new RegExp(`/editor/${PRODUCT}`), { timeout: 30_000 });
  await expect(page.getByTestId("editor-canvas")).toBeVisible({ timeout: 60_000 });

  await page.getByRole("button", { name: "Сэргээх" }).click();
  await expect(page.getByText(/· 1 лого ·/)).toBeVisible();
  await page.getByRole("button", { name: "Хадгалах", exact: true }).click();
  await expect(page).toHaveURL(/design=/);
  await expect(page.getByText("Хадгалагдсан", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText(/· 1 лого ·/)).toBeVisible({ timeout: 60_000 });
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
