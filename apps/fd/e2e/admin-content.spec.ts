import { expect, test, type Page } from "@playwright/test";
import { photoFile, signIn } from "./support/admin";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100/api";

/**
 * Admin › Content: a Home section's text and photos are edited, saved, shown on Home, and reset
 * back to the launch content.
 */
test("edits the ending's text and photo, shows it on Home, then resets it", async ({ page }) => {
  await signIn(page, "/admin/content");
  await expect(page.getByRole("heading", { name: "Content" })).toBeVisible();
  // The run edits real site content: keep what is there now and put it back at the end.
  const before = await page.request.get(`${API}/admin/content/home`);
  expect(before.ok()).toBe(true);
  const original = (await before.json()).data.ending as { custom: boolean; content: unknown };
  const restore = () =>
    original.custom
      ? page.request.put(`${API}/admin/content/home/ending`, { data: original.content })
      : page.request.delete(`${API}/admin/content/home/ending`);

  try {
    await editAndReset(page);
  } finally {
    expect((await restore()).ok()).toBe(true);
  }
});

async function editAndReset(page: Page) {
  const season = `E2E улирал ${Date.now().toString(36)}`;
  await page.getByRole("link", { name: "Edit Ending (Өмсөхөд бэлэн.)" }).click();
  await expect(page.getByRole("heading", { name: "Ending (Өмсөхөд бэлэн.)" })).toBeVisible();
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeDisabled();

  // Required text is checked before saving.
  const headline = page.getByLabel("Headline, first word");
  await headline.fill("");
  await expect(page.getByText("1 field to fix")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "Discard changes" }).click();

  await page.getByLabel("Eyebrow").fill(season);
  // Replace the first package's photo with an upload and drop the second package.
  await page.locator("fieldset input[type=file]").first().setInputFiles(photoFile("pack.png"));
  await expect(page.getByText("Uploaded · 4 × 4 px")).toBeVisible();
  await page.getByRole("button", { name: "Remove package 2" }).click();
  await save.click();
  await expect(page.getByText("Ending (Өмсөхөд бэлэн.) saved — live on Home")).toBeVisible();
  await expect(page.getByText("Edited", { exact: true }).filter({ visible: true })).toBeVisible();

  const home = await page.context().newPage();
  await home.goto("/");
  const ending = home.locator('[data-section="ending"]');
  await expect(ending.getByText(season)).toBeAttached();
  const packs = ending.locator("[data-pack] img");
  await expect(packs).toHaveCount(1);
  // The upload, not the stock hoodie bag.
  await expect(packs.first()).not.toHaveAttribute("src", /ecad28e3c7afdfb5/);

  // Reset: Home shows the launch content again.
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Reset to default" }).click();
  await expect(page.getByText("Ending (Өмсөхөд бэлэн.) reset to the default")).toBeVisible();
  await home.reload();
  await expect(ending.getByText("2026/27 оны хичээлийн жил")).toBeAttached();
  await expect(ending.locator("[data-pack] img")).toHaveCount(2);
}
