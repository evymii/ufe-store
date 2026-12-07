import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { ProductReadinessDto } from "@ums/shared";
import { addPhoto, app, createUser, RUN, seedAsset } from "./helpers";

/**
 * The short admin path: create a product with its sizes in one call (optionally copying another
 * product's 3D setup), check the go-live checklist, and publish product + customisation at once.
 */
describe("one-step product creation and go-live", () => {
  let admin: Awaited<ReturnType<typeof createUser>>;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    admin = await createUser("ADMIN");
    const cat = await admin.agent
      .post("/api/admin/categories")
      .send({ name: "Tees", slug: `tees-${RUN}`, status: "PUBLISHED" });
    ids.category = cat.body.data.id;
    const navy = await admin.agent.post("/api/admin/colors").send({ name: "Navy", hex: "#14213d" });
    ids.navy = navy.body.data.id;
    const model = await admin.agent
      .post("/api/admin/models")
      .field("name", "Hoodie")
      .attach("file", seedAsset("hoodie.glb"), "hoodie.glb");
    expect(model.body.data.status).toBe("VALID");
    ids.model = model.body.data.id;
  });

  const create = (body: Record<string, unknown>) =>
    admin.agent.post("/api/admin/products").send({
      description: "",
      categoryId: ids.category,
      basePrice: 4_500_000,
      ...body,
    });

  it("creates a product with its size run and generated SKUs", async () => {
    const res = await create({
      name: "Plain Tee",
      slug: `plain-tee-${RUN}`,
      sizes: [
        { size: "S", stock: 5 },
        { size: "M", stock: 8 },
        { size: "2XL", stock: 0 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("DRAFT");
    expect(res.body.data.variants.map((v: { size: string }) => v.size)).toEqual(["S", "M", "2XL"]);
    expect(res.body.data.variants[2].sku).toBe(`PLAIN-TEE-${RUN}-2XL`.toUpperCase());
    ids.plain = res.body.data.id;
  });

  it("rejects a size listed twice", async () => {
    const res = await create({
      name: "Dup",
      slug: `dup-${RUN}`,
      sizes: [
        { size: "m", stock: 1 },
        { size: "M", stock: 1 },
      ],
    });
    expect(res.status).toBe(400);
  });

  it("puts a product without a 3D setup live as a plain product, once it has a photo", async () => {
    const before = await admin.agent.get(`/api/admin/products/${ids.plain}/readiness`).expect(200);
    const blocked = before.body.data as ProductReadinessDto;
    // Customers buy from the photos: none blocks go-live. The 3D editor is optional.
    expect(blocked.canGoLive).toBe(false);
    expect(blocked.items.find((i) => i.key === "photos")).toMatchObject({
      ok: false,
      required: true,
    });
    expect(blocked.items.find((i) => i.key === "customization")).toMatchObject({
      ok: true,
      required: false,
    });
    await admin.agent.post(`/api/admin/products/${ids.plain}/go-live`).expect(422);

    await addPhoto(admin.agent, ids.plain);
    const r = await admin.agent.get(`/api/admin/products/${ids.plain}/readiness`).expect(200);
    const data = r.body.data as ProductReadinessDto;
    expect(data.canGoLive).toBe(true);
    expect(data.live).toBe(false);
    expect(data.customization).toBe("none");

    const live = await admin.agent.post(`/api/admin/products/${ids.plain}/go-live`).expect(200);
    expect(live.body.data).toMatchObject({ live: true, status: "PUBLISHED" });
    // Retrying is harmless.
    await admin.agent.post(`/api/admin/products/${ids.plain}/go-live`).expect(200);
    await request(app).get(`/api/products/plain-tee-${RUN}`).expect(200);
  });

  it("refuses to go live while required items are missing", async () => {
    const res = await create({ name: "Empty", slug: `empty-${RUN}`, basePrice: 0 });
    const r = await admin.agent.post(`/api/admin/products/${res.body.data.id}/go-live`);
    expect(r.status).toBe(422);
    expect(r.body.error.details).toEqual(
      expect.arrayContaining([
        "Set a price",
        "Add at least one size",
        "Add at least one photo — customers buy from the photos",
      ]),
    );
  });

  it("copies a template's 3D setup and releases it together with the product", async () => {
    const tpl = await create({ name: "Template", slug: `template-${RUN}` });
    ids.template = tpl.body.data.id;
    await admin.agent
      .put(`/api/admin/customization/${ids.template}`)
      .send({
        modelId: ids.model,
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
      .post(`/api/admin/products/${ids.template}/zones`)
      .send({ key: "body", label: "Body", meshNames: ["Body"], colorIds: [ids.navy] })
      .expect(201);
    await admin.agent
      .post(`/api/admin/products/${ids.template}/regions`)
      .send({
        key: "front",
        label: "Front",
        meshName: "Body",
        uvMin: [0.1, 0.1],
        uvMax: [0.5, 0.5],
        allowedTypes: ["logo"],
      })
      .expect(201);

    const copy = await create({
      name: "Copied Hoodie",
      slug: `copied-${RUN}`,
      sizes: [{ size: "L", stock: 3 }],
      templateProductId: ids.template,
    });
    expect(copy.status).toBe(201);
    const id = copy.body.data.id as string;

    const draft = await admin.agent.get(`/api/admin/customization/${id}`).expect(200);
    expect(draft.body.data).toMatchObject({
      modelId: ids.model,
      tools: { colors: true, logos: false, text: false },
      colorIds: [ids.navy],
    });
    expect(draft.body.data.zones).toEqual([
      expect.objectContaining({ key: "body", meshNames: ["Body"], colorIds: [ids.navy] }),
    ]);
    expect(draft.body.data.regions).toEqual([
      expect.objectContaining({ key: "front", uvMin: [0.1, 0.1], uvMax: [0.5, 0.5] }),
    ]);
    // The template is untouched (copy, not move).
    const tplDraft = await admin.agent.get(`/api/admin/customization/${ids.template}`);
    expect(tplDraft.body.data.zones).toHaveLength(1);

    await addPhoto(admin.agent, id);
    const before = await admin.agent.get(`/api/admin/products/${id}/readiness`);
    expect(before.body.data).toMatchObject({ canGoLive: true, customization: "draft" });

    const live = await admin.agent.post(`/api/admin/products/${id}/go-live`).expect(200);
    expect(live.body.data).toMatchObject({ live: true, customization: "live" });
    const cfg = await request(app).get(`/api/products/copied-${RUN}/configuration`).expect(200);
    expect(cfg.body.data.version).toBe(1);
    expect(cfg.body.data.zones[0].key).toBe("body");
  });

  it("blocks go-live when a started 3D setup is incomplete", async () => {
    const res = await create({
      name: "Half done",
      slug: `half-${RUN}`,
      sizes: [{ size: "M", stock: 1 }],
    });
    const id = res.body.data.id as string;
    const draft = await admin.agent.get(`/api/admin/customization/${id}`);
    await admin.agent
      .put(`/api/admin/customization/${id}`)
      .send({ ...draft.body.data, modelId: ids.model, logoIds: [], fontIds: [], colorIds: [] })
      .expect(200);
    const r = await admin.agent.get(`/api/admin/products/${id}/readiness`);
    expect(r.body.data.canGoLive).toBe(false);
    expect(r.body.data.items.find((i: { key: string }) => i.key === "customization")).toMatchObject(
      { ok: false, required: true },
    );
    await admin.agent.post(`/api/admin/products/${id}/go-live`).expect(422);
  });
});
