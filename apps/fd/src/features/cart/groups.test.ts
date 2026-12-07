import { describe, expect, it } from "vitest";
import type { DesignDocument, OrderItemDto } from "@ums/shared";
import type { CartLine } from "./cart-store";
import { groupCartLines, groupOrderItems } from "./groups";

const design = (color: string) =>
  ({ productId: "p", zoneColors: { body: color }, elements: [] }) as unknown as DesignDocument;

const line = (over: Partial<CartLine>): CartLine => ({
  id: Math.random().toString(36),
  productId: "p",
  variantId: "v",
  slug: "hoodie",
  name: "Hoodie",
  size: "M",
  imageUrl: null,
  unitPrice: 100,
  currency: "MNT",
  quantity: 1,
  addedAt: "2026-12-04T00:00:00.000Z",
  ...over,
});

describe("groupCartLines", () => {
  it("keeps a design's size run together and every other line on its own", () => {
    const lines = [
      line({ size: "S", design: design("navy"), groupId: "g1" }),
      line({ size: "M" }),
      line({ size: "L", design: design("navy"), groupId: "g1" }),
      line({ size: "M", design: design("red") }),
    ];
    const groups = groupCartLines(lines);
    expect(groups.map((g) => g.lines.map((l) => l.index))).toEqual([[0, 2], [1], [3]]);
    expect(groups.map((g) => g.designed)).toEqual([true, false, true]);
  });
});

describe("groupOrderItems", () => {
  const item = (over: Partial<OrderItemDto>): OrderItemDto => ({
    id: Math.random().toString(36),
    productId: "p",
    variantId: "v",
    name: "Hoodie",
    slug: "hoodie",
    size: "M",
    sku: "H-M",
    imageUrl: null,
    quantity: 1,
    unitPrice: 100,
    lineTotal: 100,
    design: null,
    designDocument: null,
    ...over,
  });

  it("groups items that carry the same design (one print job)", () => {
    const groups = groupOrderItems([
      item({ size: "S", designDocument: design("navy") }),
      item({ size: "L", designDocument: design("navy") }),
      item({ size: "M", designDocument: design("red") }),
      item({ size: "M" }),
      item({ size: "M" }),
    ]);
    expect(groups.map((g) => g.lines.map((l) => l.line.size))).toEqual([
      ["S", "L"],
      ["M"],
      ["M"],
      ["M"],
    ]);
  });
});
