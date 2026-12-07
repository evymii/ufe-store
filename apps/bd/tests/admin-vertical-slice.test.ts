import { describe, expect, it, beforeAll } from "vitest";
import request from "supertest";
import type { DesignDocument, ProductConfiguration } from "@ums/shared";
import { addPhoto, app, createUser, RUN, seedAsset } from "./helpers";

const SLUG = `test-hoodie-${RUN}`;

/**
 * The first-milestone workflow end to end through the HTTP API:
 * admin builds a hoodie from scratch → publishes → storefront + editor configuration reflect it
 * → a customer saves a valid design, and invalid designs are rejected.
 */
describe("admin → storefront vertical slice", () => {
  let admin: Awaited<ReturnType<typeof createUser>>;
  const ids: Record<string, string> = {};
  let config: ProductConfiguration;

  beforeAll(async () => {
    admin = await createUser("ADMIN");
  });

  it("creates the catalogue library", async () => {
    const cat = await admin.agent
      .post("/api/admin/categories")
      .send({ name: "Hoodies", slug: `hoodies-${RUN}`, status: "PUBLISHED" });
    expect(cat.status).toBe(201);
    ids.category = cat.body.data.id;

    for (const [name, hex] of [
      ["Navy", "#14213d"],
      ["White", "#F4F4F2"],
      ["Gold", "#C9A227"],
    ] as const) {
      const c = await admin.agent.post("/api/admin/colors").send({ name: `${name}`, hex });
      expect(c.status).toBe(201);
      expect(c.body.data.hex).toBe(hex.toUpperCase());
      ids[name] = c.body.data.id;
    }

    const logo = await admin.agent
      .post("/api/admin/logos")
      .field("name", "Monogram")
      .field("tintable", "true")
      .attach("file", seedAsset("logos", "monogram.svg"), "monogram.svg");
    expect(logo.status).toBe(201);
    expect(logo.body.data.aspectRatio).toBeCloseTo(1);
    ids.logo = logo.body.data.id;
    await admin.agent
      .patch(`/api/admin/logos/${ids.logo}`)
      .send({ status: "PUBLISHED", colorIds: [ids.White, ids.Gold] })
      .expect(200);

    const font = await admin.agent
      .post("/api/admin/fonts")
      .field("family", "Oswald")
      .field("displayName", "Varsity")
      .field("weight", "600")
      .attach("file", seedAsset("fonts", "oswald-latin-600-normal.woff2"), "oswald.woff2");
    expect(font.status).toBe(201);
    expect(font.body.data.asset.mimeType).toBe("font/woff2");
    ids.font = font.body.data.id;
    await admin.agent
      .patch(`/api/admin/fonts/${ids.font}`)
      .send({ status: "PUBLISHED" })
      .expect(200);
  });

  it("uploads and validates the GLB model", async () => {
    const res = await admin.agent
      .post("/api/admin/models")
      .field("name", "Hoodie")
      .attach("file", seedAsset("hoodie.glb"), "hoodie.glb");
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("VALID");
    expect(res.body.data.meshNames).toEqual(
      expect.arrayContaining(["Body", "LeftSleeve", "RightSleeve", "Hood", "Cuffs", "Drawstrings"]),
    );
    expect(res.body.data.validation.errors).toEqual([]);
    ids.model = res.body.data.id;
  });

  it("creates the product with variants", async () => {
    const p = await admin.agent.post("/api/admin/products").send({
      name: "Test Hoodie",
      slug: SLUG,
      description: "Warm",
      categoryId: ids.category,
      basePrice: 5500,
    });
    expect(p.status).toBe(201);
    expect(p.body.data.status).toBe("DRAFT");
    ids.product = p.body.data.id;

    // cannot publish without variants
    const early = await admin.agent
      .patch(`/api/admin/products/${ids.product}/status`)
      .send({ status: "PUBLISHED" });
    expect(early.status).toBe(422);

    for (const [i, size] of ["S", "M", "L"].entries()) {
      await admin.agent
        .post(`/api/admin/products/${ids.product}/variants`)
        .send({ sku: `TH-${RUN}-${size}`.toUpperCase(), size, stock: 10, sortOrder: i })
        .expect(201);
    }
    // ...nor without a photo: customers buy from the photos.
    const noPhoto = await admin.agent
      .patch(`/api/admin/products/${ids.product}/status`)
      .send({ status: "PUBLISHED" });
    expect(noPhoto.status).toBe(422);
    expect(noPhoto.body.error.details).toContain("Add at least one photo");

    await addPhoto(admin.agent, ids.product);
    await admin.agent
      .patch(`/api/admin/products/${ids.product}/status`)
      .send({ status: "PUBLISHED" })
      .expect(200);
  });

  it("blocks publishing an incomplete customisation", async () => {
    const check = await admin.agent.get(`/api/admin/customization/${ids.product}/check`);
    expect(check.body.data.ok).toBe(false);
    expect(check.body.data.errors).toContain("Assign a 3D model");
    await admin.agent.post(`/api/admin/customization/${ids.product}/publish`).expect(422);
    // not visible to customers yet
    await request(app).get(`/api/products/${SLUG}/configuration`).expect(404);
  });

  it("configures zones, regions and assignments, then publishes", async () => {
    const pid = ids.product;
    await admin.agent
      .put(`/api/admin/customization/${pid}`)
      .send({
        modelId: ids.model,
        tools: { colors: true, logos: true, text: true },
        limits: {
          maxElements: 4,
          maxTextLength: 20,
          maxTextLines: 2,
          logoWidthCm: { min: 4, max: 20, default: 10 },
          textSizeCm: { min: 1, max: 8, default: 3 },
        },
        logoIds: [ids.logo],
        fontIds: [ids.font],
        colorIds: [ids.White, ids.Gold],
      })
      .expect(200);

    const badZone = await admin.agent.post(`/api/admin/products/${pid}/zones`).send({
      key: "body",
      label: "Body",
      meshNames: ["Body"],
      colorIds: [ids.Navy],
      defaultColorId: ids.White,
    });
    expect(badZone.status).toBe(400); // default must be in the zone palette

    await admin.agent
      .post(`/api/admin/products/${pid}/zones`)
      .send({
        key: "body",
        label: "Body",
        meshNames: ["Body", "Pocket"],
        colorIds: [ids.Navy, ids.White],
        defaultColorId: ids.Navy,
      })
      .expect(201);
    const typo = await admin.agent
      .post(`/api/admin/products/${pid}/zones`)
      .send({ key: "hood", label: "Hood", meshNames: ["Hoood"], colorIds: [ids.Navy] });
    expect(typo.status).toBe(201);

    const region = await admin.agent.post(`/api/admin/products/${pid}/regions`).send({
      key: "front",
      label: "Front chest",
      meshName: "Body",
      uvMin: [0.15, 0.4],
      uvMax: [0.35, 0.9],
      allowedTypes: ["logo", "text"],
      maxElements: 2,
    });
    expect(region.status).toBe(201);

    const check = await admin.agent.get(`/api/admin/customization/${pid}/check`);
    expect(check.body.data.errors).toEqual([expect.stringContaining("Hoood")]);
    await admin.agent
      .put(`/api/admin/products/${pid}/zones/${typo.body.data.id}`)
      .send({
        key: "hood",
        label: "Hood",
        meshNames: ["Hood"],
        colorIds: [ids.Navy],
        defaultColorId: ids.Navy,
      })
      .expect(200);

    const pub = await admin.agent.post(`/api/admin/customization/${pid}/publish`);
    expect(pub.status).toBe(201);
    expect(pub.body.data.version).toBe(1);

    // republishing unchanged config is a conflict
    await admin.agent.post(`/api/admin/customization/${pid}/publish`).expect(409);
  });

  it("exposes the published configuration to the storefront and editor", async () => {
    const list = await request(app).get(
      `/api/products?q=${encodeURIComponent("Test Hoodie")}&pageSize=60`,
    );
    expect(list.body.data.map((p: { slug: string }) => p.slug)).toContain(SLUG);

    const detail = await request(app).get(`/api/products/${SLUG}`);
    expect(detail.body.data.customizable).toBe(true);
    expect(detail.body.data.variants).toHaveLength(3);
    expect(detail.body.data.variants[0].stock).toBeUndefined();

    const res = await request(app).get(`/api/products/${SLUG}/configuration`);
    expect(res.status).toBe(200);
    expect(res.headers.etag).toBe(`"cfg-${ids.product}-v1"`);
    config = res.body.data;
    expect(config.model.url).toMatch(/^http:\/\/assets\.test\/models\//);
    expect(config.zones.map((z) => z.key)).toEqual(["body", "hood"]);
    expect(config.logos.map((l) => l.id)).toEqual([ids.logo]);
    expect(config.logos[0]!.colorIds.sort()).toEqual([ids.White, ids.Gold].sort());
    expect(config.fonts[0]!.family).toBe("Oswald");
    expect(config.colors.map((c) => c.name).sort()).toEqual(["Gold", "Navy", "White"]);

    await request(app)
      .get(`/api/products/${SLUG}/configuration`)
      .set("If-None-Match", res.headers.etag!)
      .expect(304);
  });

  it("unpublished draft edits do not leak to customers until republished", async () => {
    await admin.agent.patch(`/api/admin/colors/${ids.Gold}`).send({ name: "Old Gold" }).expect(200);
    const before = await request(app).get(`/api/products/${SLUG}/configuration`);
    expect(before.body.data.colors.find((c: { id: string }) => c.id === ids.Gold).name).toBe(
      "Gold",
    );
    const detail = await admin.agent.get(`/api/admin/products/${ids.product}`);
    expect(detail.body.data.hasUnpublishedChanges).toBe(true);
    await admin.agent.post(`/api/admin/customization/${ids.product}/publish`).expect(201);
    const after = await request(app).get(`/api/products/${SLUG}/configuration`);
    expect(after.body.data.version).toBe(2);
    expect(after.body.data.colors.find((c: { id: string }) => c.id === ids.Gold).name).toBe(
      "Old Gold",
    );
    // the old version is still retrievable for designs created against it
    const v1 = await request(app).get(`/api/products/${SLUG}/configuration?version=1`);
    expect(v1.body.data.version).toBe(1);
  });

  it("validates and versions customer designs", async () => {
    const customer = await createUser();
    const now = new Date().toISOString();
    const region = config.regions[0]!;
    const doc: DesignDocument = {
      schemaVersion: 1,
      productId: ids.product,
      configVersion: 1,
      zoneColors: { body: ids.White, hood: ids.Navy },
      elements: [
        {
          id: "el1",
          type: "logo",
          logoId: ids.logo,
          regionId: region.id,
          meshName: "Body",
          position: [0, 0.4, 0.15],
          normal: [0, 0, 1],
          uv: [0.25, 0.6],
          rotation: 0,
          opacity: 1,
          widthCm: 10,
          tintColorId: ids.Gold,
          hidden: false,
          locked: false,
        },
        {
          id: "el2",
          type: "text",
          text: "CLASS OF 2027",
          fontId: ids.font,
          colorId: ids.White,
          sizeCm: 3,
          letterSpacing: 0.05,
          lineHeight: 1.1,
          align: "center",
          regionId: region.id,
          meshName: "Body",
          position: [0, 0.3, 0.15],
          normal: [0, 0, 1],
          uv: [0.25, 0.5],
          rotation: 0,
          opacity: 1,
          hidden: false,
          locked: false,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    await request(app).post("/api/designs").send({ name: "Mine", document: doc }).expect(401);

    const created = await customer.agent.post("/api/designs").send({ name: "Mine", document: doc });
    expect(created.status).toBe(201);
    expect(created.body.data.version).toBe(1);
    const designId = created.body.data.id;

    // outside the placement region
    const outside = structuredClone(doc);
    outside.elements[0]!.uv = [0.7, 0.5];
    const r1 = await customer.agent
      .put(`/api/designs/${designId}`)
      .send({ name: "Mine", document: outside });
    expect(r1.status).toBe(422);
    expect(JSON.stringify(r1.body.error.details)).toContain("гадуур");

    // colour not allowed in zone
    const badColor = structuredClone(doc);
    badColor.zoneColors.hood = ids.Gold;
    expect(
      (
        await customer.agent
          .put(`/api/designs/${designId}`)
          .send({ name: "Mine", document: badColor })
      ).status,
    ).toBe(422);

    // text too long
    const longText = structuredClone(doc);
    (longText.elements[1] as { text: string }).text = "X".repeat(25);
    expect(
      (
        await customer.agent
          .put(`/api/designs/${designId}`)
          .send({ name: "Mine", document: longText })
      ).status,
    ).toBe(422);

    // valid save creates version 2
    const saved = await customer.agent
      .put(`/api/designs/${designId}`)
      .send({ name: "Renamed", document: doc });
    expect(saved.status).toBe(200);
    expect(saved.body.data.version).toBe(2);
    expect(saved.body.data.name).toBe("Renamed");

    // ownership
    const other = await createUser();
    await other.agent.get(`/api/designs/${designId}`).expect(404);
    await other.agent
      .put(`/api/designs/${designId}`)
      .send({ name: "x", document: doc })
      .expect(404);
    expect((await other.agent.get(`/api/designs`)).body.data).toEqual([]);
    expect((await customer.agent.get(`/api/designs`)).body.data).toHaveLength(1);
  });

  it("new logos go live automatically and archived ones leave the editor", async () => {
    const before = await request(app).get(`/api/products/${SLUG}/configuration`);
    const up = await admin.agent
      .post("/api/admin/logos")
      .field("name", `Auto ${RUN}`)
      .attach("file", seedAsset("logos", "crest.svg"), "crest.svg");
    expect(up.status).toBe(201);
    expect(up.body.data.status).toBe("PUBLISHED");
    expect(up.body.data.autoPublish.published).toContain("Test Hoodie");

    const after = await request(app).get(`/api/products/${SLUG}/configuration`);
    expect(after.body.data.version).toBe(before.body.data.version + 1);
    expect(after.body.data.logos.map((l: { id: string }) => l.id)).toContain(up.body.data.id);

    const archived = await admin.agent.delete(`/api/admin/logos/${up.body.data.id}`);
    expect(archived.status).toBe(200);
    const final = await request(app).get(`/api/products/${SLUG}/configuration`);
    expect(final.body.data.logos.map((l: { id: string }) => l.id)).not.toContain(up.body.data.id);

    // A draft logo that is later published also appears automatically.
    const draft = await admin.agent
      .post("/api/admin/logos")
      .field("name", `Later ${RUN}`)
      .attach("file", seedAsset("logos", "badge.svg"), "badge.svg");
    await admin.agent.patch(`/api/admin/logos/${draft.body.data.id}`).send({ status: "DRAFT" });
    await admin.agent.delete(`/api/admin/logos/${draft.body.data.id}`).expect(200);
    const second = await admin.agent
      .post("/api/admin/logos")
      .field("name", `Later2 ${RUN}`)
      .attach("file", seedAsset("logos", "wordmark.svg"), "wordmark.svg");
    await admin.agent.patch(`/api/admin/logos/${second.body.data.id}`).send({ status: "DRAFT" });
    const hidden = await request(app).get(`/api/products/${SLUG}/configuration`);
    expect(hidden.body.data.logos.map((l: { id: string }) => l.id)).not.toContain(
      second.body.data.id,
    );
    // Unassign it entirely, then publish: it must be re-added and go live.
    const { prisma } = await import("../src/config/prisma");
    await prisma.productLogo.deleteMany({ where: { logoId: second.body.data.id } });
    const pub = await admin.agent
      .patch(`/api/admin/logos/${second.body.data.id}`)
      .send({ status: "PUBLISHED" });
    expect(pub.body.data.autoPublish.published).toContain("Test Hoodie");
    const shown = await request(app).get(`/api/products/${SLUG}/configuration`);
    expect(shown.body.data.logos.map((l: { id: string }) => l.id)).toContain(second.body.data.id);
  });
});
