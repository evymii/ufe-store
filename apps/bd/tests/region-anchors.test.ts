import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { ConfiguredRegion } from "@ums/shared";
import { addPhoto, app, createUser, RUN, seedAsset } from "./helpers";

/**
 * Named one-tap placement spots ("Зүүн цээж" at 9 cm): stored per region, validated against the
 * region bounds, published in the configuration snapshot and copied with the 3D setup.
 */
describe("placement spots (region anchors)", () => {
  let admin: Awaited<ReturnType<typeof createUser>>;
  const ids: Record<string, string> = {};
  const slug = `spots-${RUN}`;

  const region = (anchors: unknown[]) => ({
    key: "front",
    label: "Урд тал",
    meshName: "Body",
    uvMin: [0.1, 0.1],
    uvMax: [0.6, 0.6],
    allowedTypes: ["logo", "text"],
    maxElements: 2,
    anchors,
  });

  beforeAll(async () => {
    admin = await createUser("ADMIN");
    const cat = await admin.agent
      .post("/api/admin/categories")
      .send({ name: "Spots", slug: `spots-cat-${RUN}`, status: "PUBLISHED" });
    const navy = await admin.agent.post("/api/admin/colors").send({ name: "Navy", hex: "#14213d" });
    ids.navy = navy.body.data.id;
    const model = await admin.agent
      .post("/api/admin/models")
      .field("name", "Hoodie")
      .attach("file", seedAsset("hoodie.glb"), "hoodie.glb");
    const product = await admin.agent.post("/api/admin/products").send({
      name: "Spots Hoodie",
      slug,
      description: "",
      categoryId: cat.body.data.id,
      basePrice: 16_000_000,
      sizes: [{ size: "M", stock: 3 }],
    });
    ids.product = product.body.data.id;
    await admin.agent
      .put(`/api/admin/customization/${ids.product}`)
      .send({
        modelId: model.body.data.id,
        tools: { colors: true, logos: false, text: false },
        limits: {
          maxElements: 4,
          maxTextLength: 20,
          maxTextLines: 2,
          logoWidthCm: { min: 4, max: 20, default: 10 },
          textSizeCm: { min: 1, max: 8, default: 3 },
        },
        logoIds: [],
        fontIds: [],
        colorIds: [ids.navy],
      })
      .expect(200);
    await admin.agent
      .post(`/api/admin/products/${ids.product}/zones`)
      .send({ key: "body", label: "Body", meshNames: ["Body"], colorIds: [ids.navy] })
      .expect(201);
  });

  it("rejects spots outside the region or with duplicate keys", async () => {
    const outside = await admin.agent
      .post(`/api/admin/products/${ids.product}/regions`)
      .send(region([{ key: "far", label: "Far", uv: [0.9, 0.9] }]));
    expect(outside.status).toBe(400);
    const dup = await admin.agent.post(`/api/admin/products/${ids.product}/regions`).send(
      region([
        { key: "a", label: "A", uv: [0.2, 0.2] },
        { key: "a", label: "B", uv: [0.3, 0.3] },
      ]),
    );
    expect(dup.status).toBe(400);
  });

  it("stores spots on the region and returns them in the draft", async () => {
    const res = await admin.agent.post(`/api/admin/products/${ids.product}/regions`).send(
      region([
        { key: "leftChest", label: "Зүүн цээж", uv: [0.45, 0.5], widthCm: 9 },
        { key: "centre", label: "Төв", uv: [0.35, 0.35] },
      ]),
    );
    expect(res.status).toBe(201);
    ids.region = res.body.data.id;
    expect(res.body.data.anchors).toEqual([
      { key: "leftChest", label: "Зүүн цээж", uv: [0.45, 0.5], widthCm: 9 },
      { key: "centre", label: "Төв", uv: [0.35, 0.35], widthCm: null },
    ]);

    const updated = await admin.agent
      .put(`/api/admin/products/${ids.product}/regions/${ids.region}`)
      .send(region([{ key: "leftChest", label: "Зүүн цээж", uv: [0.4, 0.5], widthCm: 8.5 }]))
      .expect(200);
    expect(updated.body.data.anchors).toHaveLength(1);
    const draft = await admin.agent.get(`/api/admin/customization/${ids.product}`);
    expect(draft.body.data.regions[0].anchors[0]).toMatchObject({ uv: [0.4, 0.5], widthCm: 8.5 });
  });

  it("publishes spots in the configuration snapshot", async () => {
    await addPhoto(admin.agent, ids.product);
    await admin.agent.post(`/api/admin/products/${ids.product}/go-live`).expect(200);
    const cfg = await request(app).get(`/api/products/${slug}/configuration`).expect(200);
    const front = (cfg.body.data.regions as ConfiguredRegion[])[0]!;
    expect(front.anchors).toEqual([
      { key: "leftChest", label: "Зүүн цээж", uv: [0.4, 0.5], widthCm: 8.5 },
    ]);
  });

  it("copies spots when another product reuses this 3D setup", async () => {
    const copy = await admin.agent.post("/api/admin/products").send({
      name: "Spots Copy",
      slug: `spots-copy-${RUN}`,
      description: "",
      categoryId: (await admin.agent.get(`/api/admin/products/${ids.product}`)).body.data.category
        .id,
      basePrice: 16_000_000,
      sizes: [{ size: "M", stock: 1 }],
      templateProductId: ids.product,
    });
    expect(copy.status).toBe(201);
    const draft = await admin.agent.get(`/api/admin/customization/${copy.body.data.id}`);
    expect(draft.body.data.regions[0].anchors).toEqual([
      { key: "leftChest", label: "Зүүн цээж", uv: [0.4, 0.5], widthCm: 8.5 },
    ]);
  });
});
