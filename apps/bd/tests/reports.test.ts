import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { ProductConfiguration, SalesReportDto } from "@ums/shared";
import { app, createUser, RUN } from "./helpers";
import { prisma } from "../src/config/prisma";

/**
 * Sales report and CSV export. The test database accumulates orders across runs, so assertions
 * target this run's department and order numbers rather than global totals.
 */
const DEPT = `Report club ${RUN}`;
const ids = {} as { product: string; m: string; red: string };

beforeAll(async () => {
  // The department ranking keeps the top 15 of the period, and every run books the same total.
  // Move earlier runs' report orders out of the 7-day window so this run's department ranks.
  await prisma.order.updateMany({
    where: { department: { startsWith: "Report club " }, NOT: { department: DEPT } },
    data: { createdAt: new Date("2000-01-01T00:00:00Z") },
  });
  const category = await prisma.category.create({
    data: { name: `Reports ${RUN}`, slug: `reports-${RUN}`, status: "PUBLISHED" },
  });
  const product = await prisma.product.create({
    data: {
      name: `Report Hoodie ${RUN}`,
      slug: `report-hoodie-${RUN}`,
      categoryId: category.id,
      basePrice: 16_000_000,
      status: "PUBLISHED",
      variants: { create: [{ sku: `RH-M-${RUN}`, size: "M", stock: 50 }] },
    },
    include: { variants: true },
  });
  ids.product = product.id;
  ids.m = product.variants[0]!.id;
  ids.red = `rred-${RUN}`;
  const snapshot = {
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    version: 1,
    publishedAt: new Date().toISOString(),
    model: { id: "m", version: 1, url: "x.glb", meshNames: ["Body"], cameraPresets: {} },
    zones: [
      {
        id: "z",
        key: "body",
        label: "Body",
        meshNames: ["Body"],
        defaultColorId: ids.red,
        colorIds: [ids.red],
      },
    ],
    tools: { colors: true, logos: false, text: false },
    logos: [],
    fonts: [],
    colors: [{ id: ids.red, name: `Crimson ${RUN}`, hex: "#C00000" }],
    regions: [],
    limits: {
      maxElements: 5,
      logoWidthCm: { min: 4, max: 20, default: 10 },
      textSizeCm: { min: 1, max: 10, default: 3 },
      maxTextLength: 30,
      maxTextLines: 2,
    },
  } as unknown as ProductConfiguration;
  await prisma.configurationRelease.create({
    data: { productId: product.id, version: 1, snapshot: snapshot as never },
  });
});

const order = (quantity: number, department: string, design = false) =>
  request(app)
    .post("/api/orders")
    .send({
      idempotencyKey: randomUUID(),
      customer: {
        name: "Report Buyer",
        email: `r-${RUN}@example.com`,
        phone: "99001122",
        department,
      },
      items: [
        {
          productId: ids.product,
          variantId: ids.m,
          quantity,
          ...(design
            ? {
                design: {
                  schemaVersion: 1,
                  productId: ids.product,
                  configVersion: 1,
                  zoneColors: { body: ids.red },
                  elements: [],
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              }
            : {}),
        },
      ],
    })
    .expect(201);

describe("sales report", () => {
  it("summarises booked sales by day, product, size, colour and department", async () => {
    const admin = await createUser("ADMIN");
    const a = (await order(3, DEPT, true)).body.data;
    await order(2, DEPT);
    const cancelled = (await order(1, `=HYPERLINK("x") ${RUN}`)).body.data;
    const row = await prisma.order.findUniqueOrThrow({ where: { number: cancelled.number } });
    await admin.agent
      .post(`/api/admin/orders/${row.id}/status`)
      .send({ status: "CANCELLED" })
      .expect(200);

    const res = await admin.agent.get("/api/admin/reports/sales").query({ days: 7 }).expect(200);
    const r = res.body.data as SalesReportDto;
    expect(r.days).toBe(7);
    expect(r.byDay).toHaveLength(7);
    const dept = r.byDepartment.find((d) => d.department === DEPT);
    expect(dept).toEqual({ department: DEPT, orders: 2, booked: a.total + 2 * 16_000_000 });
    // Cancelled orders are not booked sales.
    expect(r.byDepartment.some((d) => d.department.includes("HYPERLINK"))).toBe(false);
    expect(r.byProduct.find((p) => p.name === `Report Hoodie ${RUN}`)).toMatchObject({
      pieces: 5,
    });
    expect(r.byColor.find((c) => c.name === `Crimson ${RUN}`)).toMatchObject({ pieces: 3 });
    expect(r.byStatus.find((s) => s.status === "CANCELLED")!.orders).toBeGreaterThanOrEqual(1);
    const today = r.byDay.at(-1)!;
    expect(today.booked).toBeGreaterThanOrEqual(a.total + 2 * 16_000_000);

    await admin.agent.get("/api/admin/reports/sales").query({ days: 5 }).expect(400);
    const customer = await createUser();
    await customer.agent.get("/api/admin/reports/sales").expect(403);
  });

  it("exports orders as Excel-friendly CSV with formulas neutralised", async () => {
    const admin = await createUser("ADMIN");
    const res = await admin.agent
      .get("/api/admin/orders/export.csv")
      .query({ days: 7 })
      .expect(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="?orders-7d-/);
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    expect(res.text).toContain(`"${DEPT}"`);
    expect(res.text).toContain(`"'=HYPERLINK(""x"") ${RUN}"`);
    expect(res.text).toContain(`Report Hoodie ${RUN} M ×3 (custom)`);
  });
});
