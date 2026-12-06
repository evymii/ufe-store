import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import sharp from "sharp";
import {
  HOME_CONTENT_DEFAULTS,
  STOCK_SITE_IMAGES,
  type HomeContentDto,
  type SiteImageDto,
} from "@ums/shared";
import { prisma } from "../src/config/prisma";
import { app, createUser, RUN } from "./helpers";

/** Admin › Content: Home section text and photos, stored per section with built-in defaults. */
describe("site content (Home sections)", () => {
  // Sections are site-wide: put the ones this file touches back to their defaults afterwards.
  afterAll(async () => {
    await prisma.siteSection.deleteMany({ where: { key: { in: ["ending", "track"] } } });
  });

  const photo = (r: number) =>
    sharp({ create: { width: 60, height: 80, channels: 3, background: { r, g: 90, b: 200 } } })
      .png()
      .toBuffer();

  it("serves every section publicly, with defaults until edited", async () => {
    await prisma.siteSection.deleteMany({ where: { key: "track" } });
    const res = await request(app).get("/api/content/home").expect(200);
    const c = res.body.data as HomeContentDto;
    expect(Object.keys(c)).toEqual(expect.arrayContaining(["hero", "story", "ending", "track"]));
    expect(c.track.title).toBe(HOME_CONTENT_DEFAULTS.track.title);
    expect(c.hero.slides[0]!.desktop).toMatchObject({
      url: STOCK_SITE_IMAGES["hero-blue-desktop"].url,
      width: 5760,
      stock: "hero-blue-desktop",
      assetId: null,
    });
  });

  it("is admin-only to change", async () => {
    const customer = await createUser();
    await customer.agent.get("/api/admin/content/home").expect(403);
    await customer.agent.put("/api/admin/content/home/track").send({}).expect(403);
    await request(app).delete("/api/admin/content/home/track").expect(401);
    await request(app).post("/api/admin/content/images").expect(401);
  });

  it("updates text, uploads and swaps photos, and resets a section — audited", async () => {
    const admin = await createUser("ADMIN");

    // Text: validated by the shared schema; unknown sections are 404.
    const track = { eyebrow: "", title: `Шалгах ${RUN}`, body: "Шинэ тайлбар" };
    const bad = await admin.agent
      .put("/api/admin/content/home/track")
      .send({ ...track, title: "  " });
    expect(bad.status).toBe(400);
    await admin.agent.put("/api/admin/content/home/nope").send(track).expect(404);
    const saved = await admin.agent.put("/api/admin/content/home/track").send(track).expect(200);
    expect(saved.body.data).toMatchObject({ key: "track", custom: true, content: track });
    // Idempotent: the same body again leaves the same content.
    await admin.agent.put("/api/admin/content/home/track").send(track).expect(200);
    const pub = await request(app).get("/api/content/home").expect(200);
    expect(pub.body.data.track.title).toBe(track.title);

    // Photos: upload, then use it in the ending in place of the first built-in package.
    const up = await admin.agent
      .post("/api/admin/content/images")
      .attach("file", await photo(40), "pack.png")
      .expect(201);
    const uploaded = up.body.data as SiteImageDto;
    expect(uploaded).toMatchObject({ width: 60, height: 80, stock: null });
    expect(uploaded.assetId).toBeTruthy();

    const current = (await admin.agent.get("/api/admin/content/home").expect(200)).body.data;
    const ending = {
      ...current.ending.content,
      eyebrow: `Улирал ${RUN}`,
      // What the admin received can be sent back as is, with one image replaced and one removed.
      packages: [{ image: { ...uploaded, alt: "Шинэ уут" } }],
    };
    const put = await admin.agent.put("/api/admin/content/home/ending").send(ending).expect(200);
    expect(put.body.data.content.packages).toEqual([{ image: { ...uploaded, alt: "Шинэ уут" } }]);
    const home = (await request(app).get("/api/content/home").expect(200)).body
      .data as HomeContentDto;
    expect(home.ending.eyebrow).toBe(`Улирал ${RUN}`);
    expect(home.ending.packages[0]!.image.url).toBe(uploaded.url);

    // An image that does not exist is refused; layouts with a fixed count keep it.
    const ghost = await admin.agent
      .put("/api/admin/content/home/ending")
      .send({ ...ending, packages: [{ image: { assetId: "missing-asset", alt: "" } }] });
    expect(ghost.status).toBe(422);
    const tooFew = await admin.agent
      .put("/api/admin/content/home/story")
      .send({ ...HOME_CONTENT_DEFAULTS.story, steps: HOME_CONTENT_DEFAULTS.story.steps.slice(1) });
    expect(tooFew.status).toBe(400);

    // Reset: back to the default, twice is harmless.
    const reset = await admin.agent.delete("/api/admin/content/home/ending").expect(200);
    expect(reset.body.data).toMatchObject({ custom: false, updatedAt: null });
    expect(reset.body.data.content.eyebrow).toBe(HOME_CONTENT_DEFAULTS.ending.eyebrow);
    await admin.agent.delete("/api/admin/content/home/ending").expect(200);

    const logs = await prisma.auditLog.findMany({
      where: { actorId: admin.id, entityType: { in: ["SiteSection", "Asset"] } },
      select: { action: true, entityId: true },
    });
    expect(logs.map((l) => l.action)).toEqual(
      expect.arrayContaining(["content.update", "content.image_upload", "content.reset"]),
    );
    expect(logs.filter((l) => l.action === "content.reset")).toHaveLength(1);
  });

  it("falls back to the default when stored content is no longer valid", async () => {
    await prisma.siteSection.upsert({
      where: { key: "track" },
      create: { key: "track", content: { title: 42 } },
      update: { content: { title: 42 } },
    });
    const res = await request(app).get("/api/content/home").expect(200);
    expect(res.body.data.track.title).toBe(HOME_CONTENT_DEFAULTS.track.title);
  });
});
