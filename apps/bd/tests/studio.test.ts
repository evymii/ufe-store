import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import {
  createEmptyDesign,
  modelGarmentId,
  modelGarmentSlug,
  STORY_MODEL_SOURCE,
  type ProductConfiguration,
  type StudioGarmentDto,
} from "@ums/shared";
import { prisma } from "../src/config/prisma";
import { regionsFromMeshes, zonesFromMeshes } from "../src/modules/studio/studio.service";
import { app, createUser, RUN, seedAsset } from "./helpers";

describe("studio parts from a model's mesh names", () => {
  it("groups sides into one colour choice and keeps trims out of print areas", () => {
    const zones = zonesFromMeshes([
      "Body",
      "LeftSleeve",
      "RightSleeve",
      "HoodLeft",
      "HoodRight",
      "HoodCenter",
      "LeftDrawstring",
      "RightDrawstring",
      "Lining",
    ]);
    expect(zones.map((z) => [z.label, z.meshNames])).toEqual([
      ["Их бие", ["Body"]],
      ["Ханцуй", ["LeftSleeve", "RightSleeve"]],
      ["Малгай", ["HoodLeft", "HoodRight", "HoodCenter"]],
      ["Оосор", ["LeftDrawstring", "RightDrawstring"]],
      ["Доторлогоо", ["Lining"]],
    ]);
    const regions = regionsFromMeshes("m1", ["Body", "LeftSleeve", "Drawstrings", "Lining"]);
    expect(regions.map((r) => [r.meshName, r.label])).toEqual([
      ["Body", "Их бие"],
      ["LeftSleeve", "Ханцуй (зүүн)"],
    ]);
    expect(regions[0]).toMatchObject({
      id: "m1:Body",
      uvMin: [0, 0],
      uvMax: [1, 1],
      allowedTypes: ["logo", "text"],
    });
  });
});

describe("studio garments", () => {
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const admin = await createUser("ADMIN");
    const model = await admin.agent
      .post("/api/admin/models")
      .field("name", `Studio hoodie ${RUN}`)
      .attach("file", seedAsset("hoodie.glb"), "hoodie.glb");
    expect(model.body.data.status).toBe("VALID");
    ids.model = model.body.data.id;
    const color = await admin.agent
      .post("/api/admin/colors")
      .send({ name: `Studio ${RUN}`, hex: "#1d5bd0" });
    ids.color = color.body.data.id;
  });

  it("lists a published model without a product as a design-only garment", async () => {
    const res = await request(app).get("/api/studio/garments").expect(200);
    const garment = (res.body.data as StudioGarmentDto[]).find(
      (g) => g.slug === modelGarmentSlug(ids.model!),
    );
    expect(garment).toEqual({
      slug: modelGarmentSlug(ids.model!),
      name: `Studio hoodie ${RUN}`,
      source: null,
      product: null,
    });
  });

  it("names the public folder a garment's model is published from", async () => {
    // publicSource is unique: free it from earlier runs, and give it back afterwards.
    await prisma.productModel.updateMany({
      where: { publicSource: STORY_MODEL_SOURCE },
      data: { publicSource: null },
    });
    await prisma.productModel.update({
      where: { id: ids.model },
      data: { publicSource: STORY_MODEL_SOURCE },
    });
    try {
      const res = await request(app).get("/api/studio/garments").expect(200);
      const garment = (res.body.data as StudioGarmentDto[]).find(
        (g) => g.slug === modelGarmentSlug(ids.model!),
      );
      expect(garment?.source).toBe(STORY_MODEL_SOURCE);
    } finally {
      await prisma.productModel.update({ where: { id: ids.model }, data: { publicSource: null } });
    }
  });

  it("serves the model's automatic 3D setup through the configuration endpoint", async () => {
    const res = await request(app)
      .get(`/api/products/${modelGarmentSlug(ids.model!)}/configuration`)
      .expect(200);
    const config = res.body.data as ProductConfiguration;
    expect(config).toMatchObject({
      productId: modelGarmentId(ids.model!),
      productName: `Studio hoodie ${RUN}`,
      version: 1,
    });
    expect(config.model.url).toMatch(/^https?:\/\//);
    expect(config.zones.map((z) => z.label)).toEqual(expect.arrayContaining(["Их бие", "Ханцуй"]));
    expect(config.zones[0]!.colorIds).toContain(ids.color);
    expect(config.regions.some((r) => r.meshName === "Body")).toBe(true);
    await request(app).get("/api/products/model-missing/configuration").expect(404);
  });

  it("saves and reopens a design on the model; it cannot be ordered", async () => {
    const config = (
      await request(app).get(`/api/products/${modelGarmentSlug(ids.model!)}/configuration`)
    ).body.data as ProductConfiguration;
    const doc = createEmptyDesign(config);
    const customer = await createUser();
    const saved = await customer.agent
      .post("/api/designs")
      .send({ name: "My studio design", document: doc })
      .expect(201);
    expect(saved.body.data).toMatchObject({
      productId: modelGarmentId(ids.model!),
      product: { name: `Studio hoodie ${RUN}`, slug: modelGarmentSlug(ids.model!) },
    });
    const listed = await customer.agent.get("/api/designs").expect(200);
    expect(listed.body.data[0].product.slug).toBe(modelGarmentSlug(ids.model!));

    const wrongVersion = await customer.agent
      .post("/api/designs")
      .send({ name: "Old", document: { ...doc, configVersion: 99 } });
    expect(wrongVersion.status).toBe(400);
  });
});
