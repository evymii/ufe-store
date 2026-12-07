import { describe, expect, it } from "vitest";
import type { Texture } from "@gltf-transform/core";
import sharp from "sharp";
import { optimizeGlb, WEB_LEVELS } from "../src/modules/models/model-optimizer";
import { getGltfIO, validateGlb } from "../src/modules/models/model-validator";
import { seedAsset } from "./helpers";
import { texturedGarmentGlb } from "./glb-fixtures";

const pixels = async (t: Texture) =>
  sharp(Buffer.from(t.getImage()!)).removeAlpha().raw().toBuffer();

async function textures(glb: Uint8Array) {
  const doc = await (await getGltfIO()).readBinary(glb);
  const material = doc.getRoot().listMaterials()[0]!;
  return { doc, base: material.getBaseColorTexture()!, normal: material.getNormalTexture()! };
}

describe("optimizeGlb", () => {
  it("keeps a lossless master: same pixels, colourways and their images removed", async () => {
    const input = await texturedGarmentGlb();
    const original = await textures(input);
    const { master, report } = await optimizeGlb(input);
    const m = await textures(master);

    expect(
      m.doc
        .getRoot()
        .listExtensionsUsed()
        .map((e) => e.extensionName),
    ).not.toContain("KHR_materials_variants");
    expect(report).toMatchObject({
      originalBytes: input.byteLength,
      masterBytes: master.byteLength,
      materialsRemoved: 1,
      texturesBefore: 3,
      texturesAfter: 2,
      losslessImages: 2,
      normalMapCount: 1,
    });
    expect(m.base.getMimeType()).toBe("image/webp");
    expect(await pixels(m.base)).toEqual(await pixels(original.base));
    expect(await pixels(m.normal)).toEqual(await pixels(original.normal));
  });

  it("serves a lighter web copy with lossless normal maps when it fits", async () => {
    const input = await texturedGarmentGlb();
    const original = await textures(input);
    const { master, web, report } = await optimizeGlb(input, 50 * 1024 * 1024);
    const w = await textures(web);

    expect(report).toMatchObject({ webNormalMaps: "lossless", webColourQuality: 90 });
    expect(web.byteLength).toBeLessThan(master.byteLength);
    expect(await pixels(w.normal)).toEqual(await pixels(original.normal));
    // Colour images are lossy WebP: close, but not identical.
    expect(await pixels(w.base)).not.toEqual(await pixels(original.base));
  });

  it("steps down to the gentlest encoding that fits the storage limit", async () => {
    const input = await texturedGarmentGlb();
    const roomy = await optimizeGlb(input);
    // Just under the lossless copy: the next level must be used.
    const fitted = await optimizeGlb(input, roomy.web.byteLength - 1);
    expect(fitted.report.webNormalMaps).not.toBe("lossless");
    expect(fitted.web.byteLength).toBeLessThanOrEqual(roomy.web.byteLength - 1);
    expect(fitted.report.webLimitBytes).toBe(roomy.web.byteLength - 1);

    // Nothing fits: the smallest (last) level is returned for the caller to report.
    const none = await optimizeGlb(input, 1);
    const last = WEB_LEVELS[WEB_LEVELS.length - 1]!;
    expect(none.report).toMatchObject({
      webNormalMaps: last.normals,
      webColourQuality: last.colour,
    });
  });

  it("drops authoring extras from the web copy and keeps them in the master", async () => {
    const io = await getGltfIO();
    const doc = await io.readBinary(await texturedGarmentGlb());
    const node = doc.getRoot().listNodes()[0]!;
    node.setExtras({ inspector: "x".repeat(50_000) });
    node.getMesh()?.setExtras({ inspector: "y" });
    const input = await io.writeBinary(doc);

    const { master, web } = await optimizeGlb(input);
    const extras = async (glb: Uint8Array) => {
      const n = (await io.readBinary(glb)).getRoot().listNodes()[0]!;
      return [n.getExtras(), n.getMesh()?.getExtras()];
    };
    expect(await extras(web)).toEqual([{}, {}]);
    expect(await extras(master)).toEqual([{ inspector: "x".repeat(50_000) }, { inspector: "y" }]);
    expect(web.byteLength).toBeLessThan(master.byteLength);
  });

  it("never changes geometry: mesh names and every vertex attribute survive", async () => {
    // The seed hoodie has untextured meshes (aglets) whose UVs still place prints.
    const input = new Uint8Array(seedAsset("hoodie.glb"));
    const before = await validateGlb(input);
    const { master, web } = await optimizeGlb(input);
    for (const out of [master, web]) {
      const after = await validateGlb(out);
      expect(after.ok).toBe(true);
      expect(after.meshes).toEqual(before.meshes);
    }
  });
});
