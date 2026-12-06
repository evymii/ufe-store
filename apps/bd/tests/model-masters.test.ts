import request from "supertest";
import { describe, expect, it } from "vitest";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { app, createUser } from "./helpers";
import { prisma } from "../src/config/prisma";
import { archive, storage } from "../src/storage/storage";

/** Tests run outside production, so masters go to the local archive. */
const masters = archive!;
import { texturedGarmentGlb } from "./glb-fixtures";

/** Model uploads are optimised: a lossless master is archived and a web copy is served. */
describe("model masters", () => {
  it("archives the master, serves the web copy and reports the optimisation", async () => {
    const admin = await createUser("ADMIN");
    const upload = Buffer.from(await texturedGarmentGlb());
    const res = await admin.agent
      .post("/api/admin/models")
      .field("name", "Textured")
      .attach("file", upload, "textured.glb");
    expect(res.status).toBe(201);
    const dto = res.body.data;
    expect(dto.hasMaster).toBe(true);
    expect(dto.optimization).toMatchObject({
      originalBytes: upload.length,
      materialsRemoved: 1,
      texturesAfter: 2,
      webNormalMaps: "lossless",
    });
    expect(dto.asset.sizeBytes).toBe(dto.optimization.webBytes);

    // The public asset is the web copy; the master sits in the private archive.
    const row = await prisma.productModel.findUniqueOrThrow({
      where: { id: dto.id },
      include: { asset: true },
    });
    const web = await storage.get(row.asset.storageKey);
    expect(web.length).toBe(dto.optimization.webBytes);
    const master = await masters.get(row.masterKey!);
    expect(master.length).toBe(dto.optimization.masterBytes);
    expect(row.masterBytes).toBe(master.length);

    // Admins can download the master; it parses and carries no colourways.
    const dl = await admin.agent
      .get(`/api/admin/models/${dto.id}/master`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on("data", (c: Buffer) => chunks.push(c));
        r.on("end", () => cb(null, Buffer.concat(chunks)));
      });
    expect(dl.status).toBe(200);
    expect(dl.headers["content-disposition"]).toMatch(
      /attachment; filename="textured-master-v1\.glb"/,
    );
    expect(Buffer.compare(dl.body as Buffer, master)).toBe(0);
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).readBinary(dl.body);
    expect(doc.getRoot().listMaterials()).toHaveLength(1);

    // The archive is private: customers and anonymous visitors cannot read it.
    const customer = await createUser("CUSTOMER");
    expect((await customer.agent.get(`/api/admin/models/${dto.id}/master`)).status).toBe(403);
    expect((await request(app).get(`/api/admin/models/${dto.id}/master`)).status).toBe(401);
  });

  it("a new version gets its own master", async () => {
    const admin = await createUser("ADMIN");
    const res = await admin.agent
      .post("/api/admin/models")
      .field("name", "Versioned")
      .attach("file", Buffer.from(await texturedGarmentGlb()), "v1.glb")
      .expect(201);
    const first = await prisma.productModel.findUniqueOrThrow({ where: { id: res.body.data.id } });

    // Same garment without its colourway: a different file, so a different master.
    const plain = await new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .readBinary(await masters.get(first.masterKey!));
    plain.getRoot().listTextures()[0]!.setName("renamed");
    const v2 = Buffer.from(
      await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(plain),
    );
    const replaced = await admin.agent
      .put(`/api/admin/models/${first.id}/file`)
      .attach("file", v2, "v2.glb")
      .expect(200);
    expect(replaced.body.data.version).toBe(2);
    const second = await prisma.productModel.findUniqueOrThrow({ where: { id: first.id } });
    expect(second.masterKey).not.toBe(first.masterKey);
    expect(await masters.exists(first.masterKey!)).toBe(true); // older masters are kept
  });

  it("models uploaded before optimisation have no master", async () => {
    const admin = await createUser("ADMIN");
    const res = await admin.agent
      .post("/api/admin/models")
      .field("name", "Legacy")
      .attach("file", Buffer.from(await texturedGarmentGlb()), "legacy.glb")
      .expect(201);
    await prisma.productModel.update({
      where: { id: res.body.data.id },
      data: { masterKey: null, masterBytes: null, optimization: undefined },
    });
    const dto = (await admin.agent.get(`/api/admin/models/${res.body.data.id}`)).body.data;
    expect(dto.hasMaster).toBe(false);
    expect((await admin.agent.get(`/api/admin/models/${dto.id}/master`)).status).toBe(404);
  });
});
