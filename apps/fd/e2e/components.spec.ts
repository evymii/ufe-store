import { expect, test } from "@playwright/test";

// /styleguide renders the shared UI components exactly as the store uses them.
test("chips and swatches are single-choice radio groups with keyboard support", async ({
  page,
}) => {
  await page.goto("/styleguide");

  const chips = page.getByRole("radiogroup", { name: "Хувцас" });
  await expect(chips.getByRole("radio", { name: "Худи" })).toHaveAttribute("aria-checked", "true");
  await chips.getByRole("radio", { name: "Футболк" }).click();
  await expect(chips.getByRole("radio", { name: "Футболк" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.keyboard.press("ArrowRight");
  await expect(chips.getByRole("radio", { name: "Свитшот" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  const swatches = page.getByRole("radiogroup", { name: "Өнгө" });
  const ink = swatches.getByRole("radio", { name: "Хар" });
  await ink.click();
  await expect(ink).toHaveAttribute("aria-checked", "true");
  // Figma: 44px touch target.
  const box = await ink.boundingBox();
  expect(box?.width).toBe(44);
  expect(box?.height).toBe(44);
});
