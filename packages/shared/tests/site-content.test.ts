import { describe, expect, it } from "vitest";
import {
  defaultHomeContent,
  HOME_CONTENT_DEFAULTS,
  HOME_SECTION_KEYS,
  homeSectionSchemas,
  resolveSiteImages,
  siteImageAssetIds,
  siteImageInputSchema,
  STOCK_SITE_IMAGES,
} from "../src";

describe("home content", () => {
  it("ships defaults that pass every section schema", () => {
    for (const key of HOME_SECTION_KEYS) {
      expect(homeSectionSchemas[key].safeParse(HOME_CONTENT_DEFAULTS[key]).success, key).toBe(true);
    }
  });

  it("resolves the default photos to the stock photos on the CDN, with their size", () => {
    const c = defaultHomeContent();
    expect(c.hero.slides[0]!.desktop).toEqual({
      url: STOCK_SITE_IMAGES["hero-blue-desktop"].url,
      width: 5760,
      height: 3040,
      alt: "",
      assetId: null,
      stock: "hero-blue-desktop",
    });
    expect(c.hero.slides[0]!.desktop.url).toMatch(/^https:\/\/res\.cloudinary\.com\//);
    // Every stock photo is a stored image the storage housekeeping can recognise.
    for (const s of Object.values(STOCK_SITE_IMAGES))
      expect(s.url.endsWith(s.storageKey.replace(/\.png$/, ""))).toBe(true);
    expect(c.closeUp.shots).toHaveLength(4);
  });

  it("takes an image as exactly one of an upload or a stock photo", () => {
    expect(siteImageInputSchema.parse({ assetId: "a1", alt: "x" })).toEqual({
      assetId: "a1",
      alt: "x",
    });
    // What the API sent back (resolved) can be saved again as is.
    expect(
      siteImageInputSchema.parse({
        url: "https://cdn/x",
        width: 1,
        height: 1,
        alt: "",
        assetId: "a1",
        stock: null,
      }),
    ).toEqual({ assetId: "a1", alt: "" });
    expect(siteImageInputSchema.safeParse({ alt: "" }).success).toBe(false);
    expect(
      siteImageInputSchema.safeParse({ assetId: "a", stock: "closeup-1", alt: "" }).success,
    ).toBe(false);
    expect(siteImageInputSchema.safeParse({ stock: "/etc/passwd", alt: "" }).success).toBe(false);
  });

  it("keeps the layouts' fixed counts: seven story steps, four close-up shots", () => {
    const story = { ...HOME_CONTENT_DEFAULTS.story };
    expect(
      homeSectionSchemas.story.safeParse({ ...story, steps: story.steps.slice(0, 6) }).success,
    ).toBe(false);
    const closeUp = HOME_CONTENT_DEFAULTS.closeUp;
    expect(
      homeSectionSchemas.closeUp.safeParse({ ...closeUp, shots: closeUp.shots.slice(1) }).success,
    ).toBe(false);
    // Lists that may shrink: hero slides, mission paragraphs, collection photos.
    const hero = HOME_CONTENT_DEFAULTS.hero;
    expect(
      homeSectionSchemas.hero.safeParse({ ...hero, slides: hero.slides.slice(0, 1) }).success,
    ).toBe(true);
    expect(homeSectionSchemas.hero.safeParse({ ...hero, slides: [] }).success).toBe(false);
  });

  it("rejects a collection card listed twice and blank required text", () => {
    const c = HOME_CONTENT_DEFAULTS.collections;
    expect(
      homeSectionSchemas.collections.safeParse({ ...c, images: [c.images[0], c.images[0]] })
        .success,
    ).toBe(false);
    expect(homeSectionSchemas.featured.safeParse({ title: "   " }).success).toBe(false);
  });

  it("collects and resolves uploaded images; a missing upload fails the section", () => {
    const data = {
      a: { assetId: "one", alt: "A" },
      list: [{ image: { assetId: "two", alt: "" } }, { image: { stock: "closeup-2", alt: "" } }],
    };
    expect(siteImageAssetIds(data)).toEqual(["one", "two"]);
    const resolved = resolveSiteImages(data, (id) => ({
      url: `https://cdn/${id}`,
      width: 10,
      height: 20,
    }));
    expect(resolved?.a).toMatchObject({ url: "https://cdn/one", alt: "A", assetId: "one" });
    expect(resolved?.list[1]!.image.url).toBe(STOCK_SITE_IMAGES["closeup-2"].url);
    expect(resolveSiteImages(data, () => null)).toBeNull();
  });
});
