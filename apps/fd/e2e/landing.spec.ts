import { expect, test } from "@playwright/test";
import { expectNothingPinned, expectPinnedStates } from "./support/pinned-section";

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
  // A colour other than the default (Navy) travels to the studio as `?color=`.
  await studio.getByRole("radio", { name: "Crimson" }).click();
  await expect(studio.getByText("Crimson", { exact: true })).toBeVisible();
  await expect(studio.locator("canvas").first()).toBeVisible({ timeout: 60_000 });

  const cta = studio.getByRole("link", { name: "Загвараа эхлэх" });
  await expect(cta).toHaveAttribute("href", /\/editor\/[^?]+\?color=/);
  await cta.click();
  // Storyboard 3 · page change: the blue panel rises over Home, then lifts off the editor.
  const opening = page.getByRole("status").filter({ hasText: "Студи нээгдэж байна" });
  await expect(opening).toBeVisible();
  await expect(page).toHaveURL(/\/editor\/[^?]+\?color=/);
  await expect(opening).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByText(/Loading garment/)).toHaveCount(0, { timeout: 60_000 });
  // The body zone (first colour group) starts in the colour picked on the home page.
  await expect(page.getByRole("radio", { name: "Crimson" }).first()).toHaveAttribute(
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
  await expect(
    story.getByRole("heading", { name: "Сургуулийнхаа өнгө төрхийг илэрхийлнэ" }),
  ).toBeVisible();
  // The real garment is on the stage, starting blank.
  await expect(story.locator("canvas")).toBeVisible({ timeout: 20_000 });
  await expect(story.getByText("Хоосон загвар")).toBeVisible();

  // Scroll through the pinned distance: the last step shows, the bar is full and the garment
  // has been packed.
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 500);
  await expect(progress).toHaveAttribute("aria-valuenow", "7", { timeout: 10_000 });
  await expect(
    story.getByRole("heading", { name: "Байгууллага, хамт олны захиалга" }),
  ).toBeVisible();
  await expect(story.getByText("Савлагаа")).toBeVisible();
});

test("landing: sideways swipes step through the story as well as scrolling", async ({ page }) => {
  await page.goto("/");
  const story = page.locator("#story");
  const progress = story.getByRole("progressbar").first();
  // Pin the story: scroll a little into it.
  await story.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 200);
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  const box = (await story.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, 400);

  // Two-finger trackpad swipe left → next step; right → back.
  await page.mouse.wheel(120, 0);
  await expect(progress).toHaveAttribute("aria-valuenow", "2", { timeout: 5_000 });
  await page.waitForTimeout(1_000); // let the swipe settle
  await page.mouse.wheel(-120, 0);
  await expect(progress).toHaveAttribute("aria-valuenow", "1", { timeout: 5_000 });

  // Mouse drag to the left → next step.
  await page.waitForTimeout(1_000);
  await page.mouse.move(box.x + box.width * 0.7, 300);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, 310, { steps: 5 });
  await page.mouse.up();
  await expect(progress).toHaveAttribute("aria-valuenow", "2", { timeout: 5_000 });

  // Vertical scrolling still works as before.
  await page.waitForTimeout(1_000);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 500);
  await expect(progress).toHaveAttribute("aria-valuenow", "7", { timeout: 10_000 });
});

test("landing: the close-up shows four colourways and flows into the next section", async ({
  page,
}) => {
  await page.goto("/");
  const closeUp = page.getByRole("region", { name: "Ерөнхий загварууд" });
  await closeUp.scrollIntoViewIfNeeded();
  await expect(closeUp.getByRole("heading", { level: 2 })).toHaveText("Ерөнхий загварууд");
  await expect(closeUp.getByRole("img")).toHaveCount(4);
  await expect(closeUp.getByRole("link", { name: "Загвараа тохируулах" })).toBeVisible();

  // Not pinned: no full-screen spacer, and the next section starts exactly where it ends.
  const gap = await closeUp.evaluate((el) => {
    const next = el.nextElementSibling!;
    return {
      pinned: !!el.querySelector(".pin-spacer"),
      gap: next.getBoundingClientRect().top - el.getBoundingClientRect().bottom,
    };
  });
  expect(gap).toEqual({ pinned: false, gap: 0 });
});

test("landing: the mission statement types its title and shows both paragraphs", async ({
  page,
}) => {
  await page.goto("/");
  const mission = page.locator('[data-section="mission"]');
  await mission.scrollIntoViewIfNeeded();
  // The heading is read as one title even though it is typed out letter by letter.
  await expect(mission.getByRole("heading", { level: 2, name: "Зорилго & зарчим" })).toBeVisible();
  await expect
    .poll(() =>
      mission
        .locator("[data-char]")
        .evaluateAll((cs) => cs.every((c) => getComputedStyle(c).opacity === "1")),
    )
    .toBe(true);
  const paragraphs = mission.locator("[data-mission-text]");
  await expect(paragraphs).toHaveCount(2);
  await expect(paragraphs.last()).toHaveCSS("opacity", "1");
});

test("landing: the two packages drop in from above and land under the headline", async ({
  page,
}) => {
  await page.goto("/");
  const ending = page.locator('[data-section="ending"]');
  const packs = ending.getByRole("img", { name: /Уутанд савлагдсан/ });
  await expect(packs).toHaveCount(2);
  // Measured when scrolling: pinned scenes above add their spacing once motion has loaded.
  const scrollEndingTo = (fromBottom: number) =>
    ending.evaluate((s, f) => {
      const top = s.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top - window.innerHeight * f);
    }, fromBottom);
  const dropOf = (i: number) =>
    ending
      .locator("[data-pack-drop]")
      .nth(i)
      .evaluate((d) => new DOMMatrix(getComputedStyle(d).transform).m42);

  // Section just entering: the packages are still high above their place.
  await expect
    .poll(async () => {
      await scrollEndingTo(0.8);
      return dropOf(0);
    })
    .toBeLessThan(-100);

  // Scrolled in: both have landed (no pin; the section scrolls on normally).
  for (const i of [0, 1])
    await expect
      .poll(async () => {
        await scrollEndingTo(0);
        return Math.abs(await dropOf(i));
      })
      .toBeLessThan(1);
  await expect(packs.first()).toBeInViewport();
});

test("landing (reduced motion): every story step is listed without pinning", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const story = page.locator("#story");
  await expect(story.getByRole("heading", { level: 3 })).toHaveCount(7);
  await expect(story.getByRole("progressbar")).toHaveCount(0);
});

test("landing (reduced motion): “Start designing” opens the studio with no page change", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const cta = page.locator("#studio").getByRole("link", { name: "Загвараа эхлэх" });
  await expect(cta).toHaveAttribute("href", /\/editor\//);
  await cta.click();
  await expect(page).toHaveURL(/\/editor\//);
  await expect(page.locator("[data-studio-overlay]")).toHaveCount(0);
});

test("landing: pinned scenes stay below the header; the close-up settles as it scrolls in", async ({
  page,
}) => {
  await page.goto("/");
  const banner = page.getByRole("banner");
  await expect(banner).toBeVisible();
  const header = await banner.boundingBox();
  const scrollTo = (y: number) => page.evaluate((y) => window.scrollTo(0, y), y);

  // The scroll story is pinned: once motion loads ScrollTrigger wraps it in a spacer, and while
  // pinned it sits directly under the header.
  const story = page.locator("#story");
  await expect(story.locator(".pin-spacer")).toBeAttached({ timeout: 15_000 });
  const storyTop = await story.evaluate(
    (s) => s.querySelector(".pin-spacer")!.getBoundingClientRect().top + window.scrollY,
  );
  await scrollTo(storyTop + 200);
  await expect
    .poll(async () => (await story.locator("[data-pin]").boundingBox())?.y)
    .toBeCloseTo(header!.height, 0);

  // The close-up is not pinned; scrolled into place, its large shot has glided into its slot.
  // Measured when scrolling, since the pinned story above keeps adjusting its spacer meanwhile.
  const closeUp = page.getByRole("region", { name: "Ерөнхий загварууд" });
  const big = closeUp.locator('[data-cu-shot="big"]');
  await expect
    .poll(
      async () => {
        await closeUp.evaluate((s, h) => {
          window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - h);
        }, header!.height);
        return big.evaluate((el) => getComputedStyle(el).transform);
      },
      { timeout: 10_000 },
    )
    .toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  await expect(closeUp.getByRole("heading", { name: "Нэр, анги, төгсөлтийн он" })).toBeVisible();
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

// docs/motion-spec.md § 5 · Collections card stack, verified as § 13 asks.
test("collections: the pinned stack brings cards 1→4 in with the scroll and back", async ({
  page,
}) => {
  await page.goto("/");
  const section = page.locator('[data-section="collections"]');
  await section.scrollIntoViewIfNeeded();
  // Pin length is three transitions of one viewport each (+=300%).
  const range = await expectPinnedStates(page, section, "data-card", ["1", "2", "3", "3", "4"]);
  expect(range.length).toBeCloseTo(3 * page.viewportSize()!.height, -1);

  // The index marker follows the card; clicking a name scrolls to that card.
  const index = section.getByRole("list", { name: "Цуглуулгын жагсаалт" });
  await index.getByRole("button", { name: /Сарын онцлох/ }).click();
  await expect(section).toHaveAttribute("data-card", "4");
  await expect(index.getByRole("button", { name: /Сарын онцлох/ })).toHaveAttribute(
    "aria-current",
    "step",
  );
  await index.getByRole("button").first().click();
  await expect(section).toHaveAttribute("data-card", "1");
});

test("collections (reduced motion): no pin; the four cards sit in a 2×2 grid", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const section = page.locator('[data-section="collections"]');
  await section.scrollIntoViewIfNeeded();
  await expectNothingPinned(page);
  await expect(section).not.toHaveAttribute("data-card");
  const cards = section.getByRole("link", { name: /нээх$/ });
  await expect(cards).toHaveCount(4);
  const [a, b, c] = await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox()));
  expect(a!.y).toBe(b!.y); // 1 and 2 side by side
  expect(c!.y).toBeGreaterThan(a!.y); // 3 starts the second row
});

test("hero: photos advance on their own and switch by drag, trackpad swipe and keys", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const hero = page.locator("section").first();
  const lines = hero.getByRole("group", { name: "Нүүр зургууд" });
  const current = lines.locator('[aria-current="true"]');
  await expect(current).toHaveAccessibleName("Зураг 1 / 3");
  // Each photo stays up for 6 s, then the next one fades in.
  await expect(current).toHaveAccessibleName("Зураг 2 / 3", { timeout: 9_000 });

  const box = (await hero.boundingBox())!;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(box.x + box.width * 0.7, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, y, { steps: 8 });
  await page.mouse.up();
  await expect(current).toHaveAccessibleName("Зураг 3 / 3");

  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.wheel(-80, 0); // two-finger swipe right → previous
  await expect(current).toHaveAccessibleName("Зураг 2 / 3");

  await lines.getByRole("button", { name: "Зураг 1 / 3" }).click();
  await expect(current).toHaveAccessibleName("Зураг 1 / 3");
  await page.keyboard.press("ArrowLeft");
  await expect(current).toHaveAccessibleName("Зураг 3 / 3");

  // Resized by the CDN for the screen, never the multi-MB originals.
  const src = await hero
    .locator("picture img")
    .first()
    .evaluate((i) => (i as HTMLImageElement).currentSrc);
  expect(src).toMatch(/^https:\/\/res\.cloudinary\.com\/.+c_limit,w_\d+\//);
  expect(errors).toEqual([]);
});

test("hero (reduced motion): photos stay put until the visitor switches them", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const lines = page.getByRole("group", { name: "Нүүр зургууд" });
  await page.waitForTimeout(7_000);
  await expect(lines.locator('[aria-current="true"]')).toHaveAccessibleName("Зураг 1 / 3");
  await lines.getByRole("button", { name: "Зураг 2 / 3" }).click();
  await expect(lines.locator('[aria-current="true"]')).toHaveAccessibleName("Зураг 2 / 3");
});
