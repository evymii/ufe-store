import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import type { ProductFacetsDto, ProductSummaryDto } from "@ums/shared";
import { app, createUser, RUN } from "./helpers";
import { prisma } from "../src/config/prisma";

/** Shop filters (colour, in-stock size, price, sale, stock) and their facet counts. */
const CAT = `filters-${RUN}`;

beforeAll(async () => {
  const category = await prisma.category.create({
    data: { name: `Filters ${RUN}`, slug: CAT, status: "PUBLISHED" },
  });
  const make = async (
    name: string,
    price: number,
    sizes: [string, number][],
    colors: { id: string; name: string; hex: string }[],
    compareAtPrice: number | null = null,
  ) => {
    const p = await prisma.product.create({
      data: {
        name,
        slug: `${name.toLowerCase()}-${RUN}`,
        categoryId: category.id,
        basePrice: price,
        compareAtPrice,
        status: "PUBLISHED",
        variants: {
          create: sizes.map(([size, stock], i) => ({
            sku: `${name}-${size}-${RUN}`,
            size,
            stock,
            sortOrder: i,
          })),
        },
      },
    });
    if (colors.length)
      await prisma.configurationRelease.create({
        data: {
          productId: p.id,
          version: 1,
          snapshot: {
            zones: [{ key: "body", colorIds: colors.map((c) => c.id) }],
            colors,
          } as never,
        },
      });
  };
  const navy = { id: `navy-${RUN}`, name: "Navy", hex: "#14213D" };
  const red = { id: `red-${RUN}`, name: "Red", hex: "#C00000" };
  await make(
    "Alpha",
    100_000_00,
    [
      ["S", 1],
      ["M", 0],
    ],
    [navy, red],
  );
  await make(
    "Bravo",
    150_000_00,
    [
      ["M", 4],
      ["XL", 2],
    ],
    [navy],
    180_000_00,
  );
  await make("Charlie", 60_000_00, [["L", 0]], []);
  // compareAtPrice below the price is ignored (not a sale).
  await make("Delta", 90_000_00, [["M", 1]], [red], 80_000_00);
});

const names = (rows: ProductSummaryDto[]) => rows.map((p) => p.name).sort();
const list = (query: Record<string, string>) =>
  request(app)
    .get("/api/products")
    .query({ category: CAT, ...query })
    .then((r) => r.body.data as ProductSummaryDto[]);

describe("shop filters", () => {
  it("returns colours, sizes and sale state on product cards", async () => {
    const rows = await list({ sort: "name" });
    expect(rows.map((p) => p.name)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    expect(rows[0]!.colors.map((c) => c.name)).toEqual(["Navy", "Red"]);
    expect(rows[1]!.sizes).toEqual(["M", "XL"]);
    expect(rows[1]!.compareAtPrice).toBe(180_000_00);
    expect(rows[3]!.compareAtPrice).toBeNull();
  });

  it("filters by colour, in-stock size, price range, sale and stock", async () => {
    expect(names(await list({ colors: `red-${RUN}` }))).toEqual(["Alpha", "Delta"]);
    // M exists on Alpha but is sold out there.
    expect(names(await list({ sizes: "M" }))).toEqual(["Bravo", "Delta"]);
    expect(names(await list({ minPrice: "9000000", maxPrice: "10000000" }))).toEqual([
      "Alpha",
      "Delta",
    ]);
    expect(names(await list({ onSale: "true" }))).toEqual(["Bravo"]);
    expect(names(await list({ inStock: "true" }))).toEqual(["Alpha", "Bravo", "Delta"]);
    expect(names(await list({ colors: `navy-${RUN}`, sizes: "XL" }))).toEqual(["Bravo"]);
  });

  it("lists only the given products (the saved list); unknown slugs are ignored", async () => {
    const saved = await request(app)
      .get("/api/products")
      .query({ slugs: `delta-${RUN},alpha-${RUN},gone-${RUN}` })
      .expect(200);
    expect(names(saved.body.data)).toEqual(["Alpha", "Delta"]);
  });

  it("sorts and paginates the filtered set", async () => {
    const res = await request(app)
      .get("/api/products")
      .query({ category: CAT, sort: "price-desc", pageSize: 2, page: 2 });
    expect(res.body.meta.total).toBe(4);
    expect(res.body.data.map((p: ProductSummaryDto) => p.name)).toEqual(["Delta", "Charlie"]);
  });

  it("counts facets over the category scope", async () => {
    const res = await request(app).get("/api/products/facets").query({ category: CAT });
    const f = res.body.data as ProductFacetsDto;
    expect(f.total).toBe(4);
    expect(f.colors.map((c) => [c.name, c.count])).toEqual([
      ["Navy", 2],
      ["Red", 2],
    ]);
    expect(f.sizes).toEqual([
      { size: "S", count: 1 },
      { size: "M", count: 2 },
      { size: "XL", count: 1 },
    ]);
    expect(f.price).toEqual({ min: 60_000_00, max: 150_000_00 });
    expect(f.onSale).toBe(1);
    expect(f.inStock).toBe(3);
  });

  it("rejects a sale price that is not above the price", async () => {
    const admin = await createUser("ADMIN");
    const p = await prisma.product.findFirstOrThrow({ where: { slug: `alpha-${RUN}` } });
    const bad = await admin.agent
      .patch(`/api/admin/products/${p.id}`)
      .send({ compareAtPrice: 50_000_00 });
    expect(bad.status).toBe(400);
    const good = await admin.agent
      .patch(`/api/admin/products/${p.id}`)
      .send({ compareAtPrice: 120_000_00 });
    expect(good.status).toBe(200);
    expect(good.body.data.compareAtPrice).toBe(120_000_00);
    // Lowering the price below the sale price later stays valid; raising it above is refused.
    await admin.agent
      .patch(`/api/admin/products/${p.id}`)
      .send({ basePrice: 130_000_00 })
      .expect(400);
  });

  it("a PATCH changes only the fields it sends (no unpublishing by default values)", async () => {
    const admin = await createUser("ADMIN");
    const cat = await prisma.category.findUniqueOrThrow({ where: { slug: CAT } });
    await admin.agent
      .patch(`/api/admin/categories/${cat.id}`)
      .send({ name: `Filters renamed ${RUN}` })
      .expect(200);
    const after = await prisma.category.findUniqueOrThrow({ where: { slug: CAT } });
    expect(after.status).toBe("PUBLISHED");
    const p = await prisma.product.findFirstOrThrow({ where: { slug: `bravo-${RUN}` } });
    await admin.agent.patch(`/api/admin/products/${p.id}`).send({ name: "Bravo" }).expect(200);
    const bravo = await prisma.product.findUniqueOrThrow({ where: { id: p.id } });
    expect(bravo.compareAtPrice).toBe(180_000_00);
  });
});
