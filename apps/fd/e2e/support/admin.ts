import type { Page } from "@playwright/test";

/** Opens an admin page, signing in on the way (the ADMIN_* staff account; override with E2E_ADMIN_*). */
export async function signIn(page: Page, path: string) {
  await page.goto(path);
  await page.waitForURL(/\/admin\/login/);
  await page.getByLabel("Username").fill(process.env.E2E_ADMIN_USERNAME ?? "manager");
  await page.getByLabel("Password").fill(process.env.E2E_ADMIN_PASSWORD ?? "9876");
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** A 4 × 4 blue PNG standing in for a photo upload. */
export const PHOTO_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEElEQVQImWOQs1kFRwzEcQCeAxBBBn4SnAAAAABJRU5ErkJggg==";

export const photoFile = (name = "photo.png") => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(PHOTO_PNG, "base64"),
});
