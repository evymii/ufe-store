import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import sharp from "sharp";
import {
  createEmptyDesign,
  modelGarmentSlug,
  type AdminDesignReviewDto,
  type DesignDocument,
  type ProductConfiguration,
  type PublicDesignDto,
} from "@ums/shared";
import { prisma } from "../src/config/prisma";
import { app, createUser, RUN, seedAsset } from "./helpers";

/** Saving as public → staff review → gallery; private and reject take it out again. */
describe("design sharing", () => {
  let doc: DesignDocument;
  let preview: string;
  let admin: Awaited<ReturnType<typeof createUser>>;
  let owner: Awaited<ReturnType<typeof createUser>>;

  beforeAll(async () => {
    admin = await createUser("ADMIN");
    owner = await createUser();
    const model = await admin.agent
      .post("/api/admin/models")
      .field("name", `Share hoodie ${RUN}`)
      .attach("file", seedAsset("hoodie.glb"), "hoodie.glb");
    await admin.agent.post("/api/admin/colors").send({ name: `Share ${RUN}`, hex: "#1d5bd0" });
    const config = (
      await request(app).get(`/api/products/${modelGarmentSlug(model.body.data.id)}/configuration`)
    ).body.data as ProductConfiguration;
    doc = createEmptyDesign(config);
    const jpeg = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 20, g: 40, b: 160 } },
    })
      .jpeg()
      .toBuffer();
    preview = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  });

  const gallery = async () =>
    (await request(app).get("/api/gallery/designs").expect(200)).body.data as PublicDesignDto[];
  const pending = async () =>
    (await admin.agent.get("/api/admin/designs").expect(200)).body.data as AdminDesignReviewDto[];

  it("keeps a design private unless the owner shares it", async () => {
    const saved = await owner.agent
      .post("/api/designs")
      .send({ name: `Private ${RUN}`, document: doc })
      .expect(201);
    expect(saved.body.data).toMatchObject({ sharing: "PRIVATE", inGallery: false });
    expect((await gallery()).some((d) => d.id === saved.body.data.id)).toBe(false);
  });

  it("needs a preview to share", async () => {
    await owner.agent
      .post("/api/designs")
      .send({ name: `No preview ${RUN}`, document: doc, sharing: "PUBLIC" })
      .expect(400);
  });

  it("shows a shared design in the gallery only after staff approve it", async () => {
    const created = await owner.agent
      .post("/api/designs")
      .send({ name: `Shared ${RUN}`, document: doc, sharing: "PUBLIC", preview })
      .expect(201);
    const id = created.body.data.id as string;
    expect(created.body.data).toMatchObject({ sharing: "PENDING", inGallery: false });
    expect((await gallery()).some((d) => d.id === id)).toBe(false);

    const review = (await pending()).find((d) => d.id === id);
    expect(review).toMatchObject({ version: 1, sharing: "PENDING", owner: { email: owner.email } });
    expect(review?.previewUrl).toMatch(/^https?:\/\//);

    // Customers cannot review.
    await owner.agent.post(`/api/admin/designs/${id}/approve`).expect(403);
    await admin.agent.post(`/api/admin/designs/${id}/approve`).expect(204);
    await admin.agent.post(`/api/admin/designs/${id}/approve`).expect(204); // idempotent
    const listed = (await gallery()).find((d) => d.id === id);
    expect(listed).toMatchObject({ name: `Shared ${RUN}`, author: "Test" });
    expect(listed?.previewUrl).toMatch(/^https?:\/\//);
    // Anyone can open the approved version as a starting point.
    const detail = await request(app).get(`/api/gallery/designs/${id}`).expect(200);
    expect(detail.body.data).toMatchObject({ id, configVersion: doc.configVersion });
    expect(detail.body.data.document.productId).toBe(doc.productId);

    const log = await prisma.auditLog.findFirst({
      where: { action: "design.approve", entityId: id },
    });
    expect(log).not.toBeNull();

    // A save without a choice changes nothing; sharing a new version keeps the approved one listed.
    await owner.agent.put(`/api/designs/${id}`).send({ name: `Shared ${RUN}`, document: doc });
    const again = await owner.agent
      .put(`/api/designs/${id}`)
      .send({ name: `Shared ${RUN}`, document: doc, sharing: "PUBLIC", preview })
      .expect(200);
    expect(again.body.data).toMatchObject({ sharing: "PENDING", inGallery: true, version: 3 });
    expect((await gallery()).some((d) => d.id === id)).toBe(true);

    // Making it private takes it out of the gallery at once.
    await owner.agent
      .put(`/api/designs/${id}`)
      .send({ name: `Shared ${RUN}`, document: doc, sharing: "PRIVATE" })
      .expect(200);
    expect((await gallery()).some((d) => d.id === id)).toBe(false);
    await request(app).get(`/api/gallery/designs/${id}`).expect(404);
  });

  it("rejecting keeps it out of the gallery", async () => {
    const created = await owner.agent
      .post("/api/designs")
      .send({ name: `Rejected ${RUN}`, document: doc, sharing: "PUBLIC", preview })
      .expect(201);
    const id = created.body.data.id as string;
    await admin.agent.post(`/api/admin/designs/${id}/reject`).expect(204);
    await admin.agent.post(`/api/admin/designs/${id}/approve`).expect(409);
    expect((await gallery()).some((d) => d.id === id)).toBe(false);
    const mine = await owner.agent.get(`/api/designs/${id}`).expect(200);
    expect(mine.body.data.sharing).toBe("REJECTED");
  });
});
