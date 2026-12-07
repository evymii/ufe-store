import { expect, test, type Page } from "@playwright/test";

/**
 * Editor tools on whichever garment the Home studio lists first (data-agnostic): layers reorder
 * by dragging, the selected layer and the summary never overlap, and anyone can export the
 * design as one ZIP. Plus the public gallery page.
 */
async function openFirstStudioGarment(page: Page) {
  await page.goto("/#studio");
  const studio = page.locator("#studio");
  await expect(
    studio.getByRole("radiogroup", { name: "Хувцас" }).getByRole("radio").first(),
  ).toBeVisible({ timeout: 30_000 });
  await studio.getByRole("link", { name: "Загвараа эхлэх" }).click();
  await page.waitForURL(/\/editor\//, { timeout: 30_000 });
  await expect(page.getByTestId("editor-canvas")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Хувцсыг ачаалж байна/)).toHaveCount(0, { timeout: 60_000 });
}

async function placeLogo(page: Page, n: number) {
  const logos = page.locator("button[aria-pressed]").filter({ has: page.locator("img") });
  if (!(await logos.first().isVisible()))
    await page.getByRole("button", { name: "Лого", exact: true }).click();
  await logos.nth(n).click();
  await page.getByTestId("placing-logo").getByRole("group").getByRole("button").nth(n).click();
  await expect(page.getByTestId("inspector")).toBeVisible();
}

test("layers reorder by drag; inspector and summary do not overlap; export downloads a ZIP", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout");
  await openFirstStudioGarment(page);
  await placeLogo(page, 0);
  await placeLogo(page, 1);

  // The floating inspector sits above the summary card.
  // The card around the (scrolling) inspector content.
  const inspector = await page.getByTestId("inspector").locator("..").boundingBox();
  const summary = await page.getByTestId("editor-summary").boundingBox();
  expect(inspector!.y + inspector!.height).toBeLessThanOrEqual(summary!.y);

  await page.getByRole("button", { name: "Давхарга" }).first().click();
  const rows = page.locator("aside li");
  const before = await rows.allInnerTexts();
  const handles = page.getByRole("button", { name: /Чирж дарааллыг солих/ });
  const from = (await handles.nth(1).boundingBox())!;
  const to = (await handles.nth(0).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++)
    await page.mouse.move(
      from.x + from.width / 2,
      from.y + from.height / 2 - ((from.y - to.y + 20) * i) / 10,
    );
  await page.mouse.up();
  await expect.poll(() => rows.allInnerTexts()).toEqual([...before].reverse());

  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    page.getByRole("button", { name: /Татах/ }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
});

test("the design gallery is linked from the store and lists approved designs", async ({ page }) => {
  await page.goto("/designs");
  await expect(page.getByRole("heading", { name: "Загварын галерей" })).toBeVisible();
  // Either approved designs or the empty state with a way into the studio.
  await expect(
    page
      .getByRole("listitem")
      .first()
      .or(page.getByRole("link", { name: "Өөрийн загвараа бүтээх" })),
  ).toBeVisible({ timeout: 30_000 });
});
