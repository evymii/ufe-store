import { describe, expect, it } from "vitest";
import { makeVariantSku, productCreateSchema, slugify } from "../src/schemas";

describe("makeVariantSku", () => {
  it("joins the slug and size in upper case", () => {
    expect(makeVariantSku("ufe-hoodie", "xl")).toBe("UFE-HOODIE-XL");
    expect(makeVariantSku("ufe-hoodie", "2 XL")).toBe("UFE-HOODIE-2XL");
  });

  it("always fits the 40-character SKU limit and keeps the size", () => {
    const sku = makeVariantSku("a-very-long-product-slug-that-goes-on-and-on", "3XL");
    expect(sku.length).toBeLessThanOrEqual(40);
    expect(sku.endsWith("-3XL")).toBe(true);
  });
});

describe("productCreateSchema", () => {
  const base = { name: "Tee", slug: "tee", categoryId: "c1", basePrice: 100 };

  it("defaults to no sizes and no template", () => {
    const r = productCreateSchema.parse(base);
    expect(r.sizes).toEqual([]);
    expect(r.templateProductId).toBeUndefined();
  });

  it("rejects the same size twice, ignoring case", () => {
    const r = productCreateSchema.safeParse({
      ...base,
      sizes: [
        { size: "m", stock: 1 },
        { size: "M", stock: 2 },
      ],
    });
    expect(r.success).toBe(false);
  });
});

describe("slugify", () => {
  it("transliterates Mongolian Cyrillic", () => {
    expect(slugify("Их сургуулийн Худи 2026")).toBe("ikh-surguuliin-khudi-2026");
    expect(slugify("Өмсгөл ба Үнэт")).toBe("omsgol-ba-unet");
  });

  it("keeps Latin names readable and trims separators", () => {
    expect(slugify("  UFE Hoodie — Navy! ")).toBe("ufe-hoodie-navy");
    expect(slugify("Café")).toBe("cafe");
  });
});
