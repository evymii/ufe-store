import { describe, expect, it } from "vitest";
import { categoryInputSchema, patchSchema, productInputSchema } from "../src";

describe("patchSchema", () => {
  it("keeps omitted fields omitted instead of filling in defaults", () => {
    // .partial() in Zod 4 would add description "", featured false, compareAtPrice null…
    expect(patchSchema(productInputSchema).parse({ basePrice: 500 })).toEqual({ basePrice: 500 });
    expect(patchSchema(categoryInputSchema).parse({ name: "Hoodies" })).toEqual({
      name: "Hoodies",
    });
  });

  it("still validates and transforms the fields that are sent", () => {
    expect(patchSchema(productInputSchema).safeParse({ basePrice: -1 }).success).toBe(false);
    expect(patchSchema(productInputSchema).parse({ currency: "mnt" })).toEqual({ currency: "MNT" });
    expect(patchSchema(productInputSchema).parse({ compareAtPrice: null })).toEqual({
      compareAtPrice: null,
    });
  });
});
