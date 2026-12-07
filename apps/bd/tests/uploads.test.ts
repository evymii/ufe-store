import { describe, expect, it } from "vitest";
import { createUser, seedAsset } from "./helpers";
import {
  assertSafeSvg,
  ensureSvgIntrinsicSize,
  storeAsset,
} from "../src/modules/assets/asset.service";
import { storage } from "../src/storage/storage";
import { prisma } from "../src/config/prisma";

describe("admin uploads", () => {
  it("rejects SVGs with script, handlers or external references", () => {
    const base = (inner: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${inner}</svg>`;
    expect(() => assertSafeSvg(base("<script>alert(1)</script>"))).toThrow(/script/);
    expect(() => assertSafeSvg(base('<rect onload="x()"/>'))).toThrow(/event handler/);
    expect(() => assertSafeSvg(base('<image href="https://evil.test/x.png"/>'))).toThrow(
      /external/,
    );
    expect(() => assertSafeSvg(base("<foreignObject></foreignObject>"))).toThrow(/foreignObject/);
    expect(() => assertSafeSvg(base('<rect width="5" height="5"/>'))).not.toThrow();
  });

  it("closes SVG bypasses (char refs, CSS, DTDs, non-SVG roots)", () => {
    const base = (inner: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${inner}</svg>`;
    expect(() => assertSafeSvg(base('<a href="&#106;avascript:x()"><rect/></a>'))).toThrow();
    expect(() => assertSafeSvg(base('<a href="java\tscript:x()"><rect/></a>'))).toThrow();
    expect(() => assertSafeSvg(base('<use href="data:image/svg+xml;base64,AAAA"/>'))).toThrow(
      /external/,
    );
    expect(() => assertSafeSvg(base("<style>@import 'https://x.test/a.css';</style>"))).toThrow(
      /import/,
    );
    expect(() => assertSafeSvg(base('<rect style="fill:url(https://x.test/a)"/>'))).toThrow(/url/);
    expect(() =>
      assertSafeSvg('<!DOCTYPE svg [<!ATTLIST svg onload CDATA "x()">]>' + base("")),
    ).toThrow(/DTD/);
    expect(() => assertSafeSvg(base('<set attributeName="href" to="https://x.test"/>'))).toThrow();
    expect(() => assertSafeSvg(`<html><body>${base("")}</body></html>`)).toThrow(/root/);
    expect(() => assertSafeSvg(`<svg${"&#99999999999999999999;".repeat(2)}`)).toThrow();
    // Legitimate artwork keeps working.
    expect(() =>
      assertSafeSvg(
        '\uFEFF<?xml version="1.0"?><!-- Illustrator --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">' +
          base('<defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/>'),
      ),
    ).not.toThrow();
  });

  it("gives viewBox-only SVGs an intrinsic size", () => {
    const out = ensureSvgIntrinsicSize(
      '<svg viewBox="0 0 300 100" width="100%"><g/></svg>',
      300,
      100,
    );
    expect(out).toBe('<svg width="300" height="100" viewBox="0 0 300 100"><g/></svg>');
    const fixed = '<svg width="20" height="10" viewBox="0 0 2 1"/>';
    expect(ensureSvgIntrinsicSize(fixed, 2, 1)).toBe(fixed);
  });

  it("stores normalised artwork, enforces logo rules and reports size limits", async () => {
    const admin = await createUser("ADMIN");
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#fff"/></svg>',
    );
    const res = await admin.agent
      .post("/api/admin/logos")
      .field("name", "ViewBox only")
      .field("description", "")
      .field("tintable", "true")
      .attach("file", svg, "vb.svg");
    expect(res.status).toBe(201);
    expect(res.body.data.aspectRatio).toBeCloseTo(2);
    expect(res.body.data.description).toBeNull();
    const asset = await prisma.asset.findUniqueOrThrow({ where: { id: res.body.data.asset.id } });
    expect(asset.width).toBe(200);

    // Tintable logos need at least one permitted colour before they can be published.
    const publish = await admin.agent
      .patch(`/api/admin/logos/${res.body.data.id}`)
      .send({ status: "PUBLISHED", colorIds: [] });
    expect(publish.status).toBe(400);
    const fullColour = await admin.agent
      .patch(`/api/admin/logos/${res.body.data.id}`)
      .send({ status: "PUBLISHED", tintable: false });
    expect(fullColour.status).toBe(200);
    expect(fullColour.body.data.colorIds).toEqual([]);

    const sliver = await admin.agent
      .post("/api/admin/logos")
      .field("name", "Sliver")
      .attach(
        "file",
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="10"/>'),
        "sliver.svg",
      );
    expect(sliver.status).toBe(400);
    expect(sliver.body.error.message).toMatch(/aspect/);

    const tooBig = await admin.agent
      .post("/api/admin/logos")
      .field("name", "Big")
      .attach("file", Buffer.alloc(2 * 1024 * 1024 + 1, 0x20), "big.svg");
    expect(tooBig.status).toBe(413);
    expect(tooBig.body.error.message).toMatch(/2 MB/);

    // Uploading identical bytes concurrently must not fail on the unique storage key.
    const same = seedAsset("logos", "badge.svg");
    const results = await Promise.all(
      [1, 2, 3].map((i) =>
        admin.agent
          .post("/api/admin/logos")
          .field("name", `Dup ${i}`)
          .attach("file", same, "b.svg"),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);
  });

  it("re-uploading restores a stored file whose row outlived it", async () => {
    const font = seedAsset("fonts", "inter-latin-700-normal.woff2");
    const first = await storeAsset({ kind: "FONT", buffer: font, originalName: "a.woff2" });
    await storage.delete(first.storageKey);
    const again = await storeAsset({ kind: "FONT", buffer: font, originalName: "a.woff2" });
    expect(again.id).toBe(first.id);
    expect(await storage.exists(first.storageKey)).toBe(true);
  });

  it("validates file content rather than extension", async () => {
    const admin = await createUser("ADMIN");
    const fakeGlb = await admin.agent
      .post("/api/admin/models")
      .field("name", "Fake")
      .attach("file", Buffer.from("not a real glb file at all"), "fake.glb");
    expect(fakeGlb.status).toBe(400);

    const wrongExt = await admin.agent
      .post("/api/admin/logos")
      .field("name", "Bad")
      .attach("file", Buffer.from("hello"), "logo.gif");
    expect(wrongExt.status).toBe(400);

    const fontAsLogo = await admin.agent
      .post("/api/admin/logos")
      .field("name", "Bad")
      .attach("file", seedAsset("fonts", "inter-latin-700-normal.woff2"), "logo.png");
    expect(fontAsLogo.status).toBe(400);
  });

  it("customers have no upload endpoints", async () => {
    const customer = await createUser();
    const res = await customer.agent
      .post("/api/admin/logos")
      .field("name", "Mine")
      .attach("file", seedAsset("logos", "monogram.svg"), "monogram.svg");
    expect(res.status).toBe(403);
  });
});
