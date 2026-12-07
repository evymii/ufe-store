import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { ProductConfiguration } from "@ums/shared";
import { app, createUser, RUN } from "./helpers";
import { prisma } from "../src/config/prisma";
import { hashPassword } from "../src/modules/auth/auth.service";

const ids = {} as { product: string; m: string; l: string; red: string; navy: string };

const customer = {
  name: "Ada Guest",
  email: `ada-${RUN}@example.com`,
  phone: "+1 555 0100",
  department: "Санхүүгийн клуб",
};
const designFor = (zoneColor: string, configVersion = 1) => ({
  schemaVersion: 1,
  productId: ids.product,
  configVersion,
  zoneColors: { body: zoneColor },
  elements: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
const checkoutBody = (items: unknown[], key = randomUUID()) => ({
  idempotencyKey: key,
  customer,
  items,
});

beforeAll(async () => {
  const category = await prisma.category.create({
    data: { name: "Orders", slug: `orders-${RUN}`, status: "PUBLISHED" },
  });
  const product = await prisma.product.create({
    data: {
      name: "Order Hoodie",
      slug: `order-hoodie-${RUN}`,
      categoryId: category.id,
      basePrice: 5000,
      status: "PUBLISHED",
      variants: {
        create: [
          { sku: `OH-M-${RUN}`, size: "M", stock: 5 },
          { sku: `OH-L-${RUN}`, size: "L", stock: 2, priceDelta: 500 },
        ],
      },
    },
    include: { variants: true },
  });
  ids.product = product.id;
  ids.m = product.variants.find((v) => v.size === "M")!.id;
  ids.l = product.variants.find((v) => v.size === "L")!.id;
  ids.red = `red-${RUN}`;
  ids.navy = `navy-${RUN}`;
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
        defaultColorId: ids.navy,
        colorIds: [ids.navy, ids.red],
      },
    ],
    tools: { colors: true, logos: false, text: false },
    logos: [],
    fonts: [],
    colors: [
      { id: ids.navy, name: "Navy", hex: "#14213D" },
      { id: ids.red, name: "Red", hex: "#C00000" },
    ],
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

describe("guest checkout", () => {
  it("quotes with server prices and flags stock problems", async () => {
    const res = await request(app)
      .post("/api/cart/quote")
      .send({
        items: [
          { productId: ids.product, variantId: ids.l, quantity: 1 },
          { productId: ids.product, variantId: ids.l, quantity: 2 },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.data.lines[0].unitPrice).toBe(5500);
    expect(res.body.data.lines[0].problem).toBeNull();
    // Second line of the same size only has one unit left after the first line.
    expect(res.body.data.lines[1].problem).toMatch(/1 ширхэг л үлдсэн/);
    expect(res.body.data.ok).toBe(false);
  });

  it("places an order without an account, decrements stock and is idempotent", async () => {
    const key = randomUUID();
    const body = checkoutBody(
      [
        {
          productId: ids.product,
          variantId: ids.m,
          quantity: 2,
          design: designFor(ids.red),
          designName: "Red one",
        },
        { productId: ids.product, variantId: ids.l, quantity: 1 },
      ],
      key,
    );
    const res = await request(app).post("/api/orders").send(body);
    expect(res.status).toBe(201);
    const order = res.body.data;
    expect(order.number).toMatch(/^UFE-[A-Z0-9]{8}$/);
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.subtotal).toBe(2 * 5000 + 5500);
    expect(order.total).toBe(order.subtotal);
    expect(order.items[0].design.zoneColors).toEqual([
      { zone: "Body", color: "Red", hex: "#C00000" },
    ]);
    expect(order.items[0].design.name).toBe("Red one");
    expect(order.department).toBe("Санхүүгийн клуб");
    // The buyer gets their exact design back (reorder), and every item its variant.
    expect(order.items[0].designDocument.zoneColors).toEqual({ body: ids.red });
    expect(order.items[0].variantId).toBe(ids.m);
    expect(order.items[1].designDocument).toBeNull();

    const m = await prisma.productVariant.findUniqueOrThrow({ where: { id: ids.m } });
    expect(m.stock).toBe(3);

    // Double submit returns the same order and does not take stock twice.
    const again = await request(app).post("/api/orders").send(body);
    expect(again.status).toBe(201);
    expect(again.body.data.number).toBe(order.number);
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: ids.m } })).stock).toBe(3);

    // Lookup needs the matching email.
    const lookup = await request(app)
      .get(`/api/orders/${order.number}`)
      .query({ email: customer.email });
    expect(lookup.status).toBe(200);
    const wrong = await request(app).get(`/api/orders/${order.number}`).query({ email: "x@y.dev" });
    expect(wrong.status).toBe(404);

    // …or the phone number given at checkout, compared by digits only.
    const byPhone = await request(app)
      .get(`/api/orders/${order.number}`)
      .query({ phone: "(1) 555-0100" });
    expect(byPhone.status).toBe(200);
    const wrongPhone = await request(app)
      .get(`/api/orders/${order.number}`)
      .query({ phone: "9900 0000" });
    expect(wrongPhone.status).toBe(404);
    // Exactly one proof is required.
    const none = await request(app).get(`/api/orders/${order.number}`);
    expect(none.status).toBe(400);
  });

  it("rejects tampered designs, overselling and invalid details", async () => {
    const badDesign = await request(app)
      .post("/api/orders")
      .send(
        checkoutBody([
          {
            productId: ids.product,
            variantId: ids.m,
            quantity: 1,
            design: designFor("not-a-colour"),
          },
        ]),
      );
    expect(badDesign.status).toBe(409);
    expect(badDesign.body.error.details[0].message).toMatch(/Загварын алдаа/);

    const oversell = await request(app)
      .post("/api/orders")
      .send(checkoutBody([{ productId: ids.product, variantId: ids.m, quantity: 20 }]));
    expect(oversell.status).toBe(409);

    const badEmail = await request(app)
      .post("/api/orders")
      .send({
        ...checkoutBody([{ productId: ids.product, variantId: ids.m, quantity: 1 }]),
        customer: { name: "x", email: "nope" },
      });
    expect(badEmail.status).toBe(400);

    const spoofedPrice = await request(app)
      .post("/api/orders")
      .send(
        checkoutBody([{ productId: ids.product, variantId: ids.m, quantity: 1, unitPrice: 1 }]),
      );
    expect(spoofedPrice.status).toBe(201);
    expect(spoofedPrice.body.data.items[0].unitPrice).toBe(5000);
  });

  it("never sells more than the stock under concurrent checkouts", async () => {
    const before = (await prisma.productVariant.findUniqueOrThrow({ where: { id: ids.l } })).stock;
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        request(app)
          .post("/api/orders")
          .send(checkoutBody([{ productId: ids.product, variantId: ids.l, quantity: 1 }])),
      ),
    );
    const placed = results.filter((r) => r.status === 201).length;
    expect(placed).toBe(before);
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: ids.l } })).stock).toBe(0);
  });
});

describe("admin orders", () => {
  it("signs in with a username, lists orders and moves them through statuses", async () => {
    const username = `staff-${RUN}`;
    await prisma.user.create({
      data: {
        email: `${username}@test.dev`,
        username,
        name: "Staff",
        role: "ADMIN",
        passwordHash: await hashPassword("9876"),
      },
    });
    const admin = request.agent(app);
    expect(
      (await admin.post("/api/auth/admin/login").send({ username, password: "nope" })).status,
    ).toBe(401);
    const login = await admin.post("/api/auth/admin/login").send({ username, password: "9876" });
    expect(login.status).toBe(200);

    // Customers cannot use the staff sign-in even with a username.
    const cust = await createUser();
    await prisma.user.update({ where: { id: cust.id }, data: { username: `cust-${RUN}` } });
    expect(
      (
        await request(app)
          .post("/api/auth/admin/login")
          .send({ username: `cust-${RUN}`, password: "Password1234" })
      ).status,
    ).toBe(401);
    expect((await cust.agent.get("/api/admin/orders")).status).toBe(403);

    const placed = await request(app)
      .post("/api/orders")
      .send(checkoutBody([{ productId: ids.product, variantId: ids.m, quantity: 1 }]));
    const stockAfterOrder = (
      await prisma.productVariant.findUniqueOrThrow({ where: { id: ids.m } })
    ).stock;

    const list = await admin.get("/api/admin/orders").query({ q: placed.body.data.number });
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    const id = list.body.data[0].id as string;

    const bad = await admin.post(`/api/admin/orders/${id}/status`).send({ status: "SHIPPED" });
    expect(bad.status).toBe(400);

    const paid = await admin
      .post(`/api/admin/orders/${id}/status`)
      .send({ status: "PAID", note: "Bank transfer" });
    expect(paid.status).toBe(200);
    expect(paid.body.data.payments[0]).toMatchObject({ provider: "manual", status: "SUCCEEDED" });
    expect(paid.body.data.allowedTransitions).toContain("IN_PRODUCTION");

    const cancelled = await admin
      .post(`/api/admin/orders/${id}/status`)
      .send({ status: "CANCELLED" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.statusHistory.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      "PENDING_PAYMENT",
      "PAID",
      "CANCELLED",
    ]);
    // Cancelling before production returns the stock.
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: ids.m } })).stock).toBe(
      stockAfterOrder + 1,
    );
    const again = await admin.post(`/api/admin/orders/${id}/status`).send({ status: "CANCELLED" });
    expect(again.status).toBe(400);

    const dash = await admin.get("/api/admin/dashboard");
    expect(dash.body.data.orders.total).toBeGreaterThan(0);
  });
});
