import { describe, expect, it } from "vitest";
import { NodeIO } from "@gltf-transform/core";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import path from "node:path";
import { prepareGarment } from "../src/modules/models/model-preparation";
import { validateGlb } from "../src/modules/models/model-validator";

const fixture = () => readFileSync(path.resolve(__dirname, "fixtures/sketchfab-like-hoodie.glb"));

describe("prepareGarment (Sketchfab-style downloads)", () => {
  it("turns a cm-scale, single-mesh, blue-textured model into a valid tintable garment", async () => {
    const io = new NodeIO();
    // Any product shape is accepted as-is; the raw download's cm scale is only a warning.
    const raw = await validateGlb(fixture());
    expect(raw.ok).toBe(true);
    expect(raw.warnings.some((w) => w.includes("real-world scale"))).toBe(true);

    const doc = await io.readBinary(new Uint8Array(fixture()));
    const report = await prepareGarment(doc, { targetHeight: 0.8 });
    expect(report.heightBefore).toBeGreaterThan(50);
    expect(report.heightAfter).toBeCloseTo(0.8, 2);
    expect(report.meshes).toEqual([{ from: "Object_2", to: "Body" }]);
    expect(report.vertexColorsRemoved).toBe(1);

    // Transforms are baked: every mesh node sits in metres with an identity world matrix.
    for (const node of doc
      .getRoot()
      .listNodes()
      .filter((n) => n.getMesh()))
      expect(node.getWorldMatrix()).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

    const glb = await io.writeBinary(doc);
    const validation = await validateGlb(glb);
    expect(validation.ok).toBe(true);
    expect(validation.boundingBox!.min[1]).toBeCloseTo(0, 3); // standing on the floor
    expect(Math.abs(validation.boundingBox!.min[0] + validation.boundingBox!.max[0])).toBeLessThan(
      1e-3,
    ); // centred

    // Base colour is now neutral grey and bright enough to tint, and its factor is white.
    const material = doc.getRoot().listMaterials()[0]!;
    expect(material.getBaseColorFactor().slice(0, 3)).toEqual([1, 1, 1]);
    const img = material.getBaseColorTexture()!.getImage()!;
    const stats = await sharp(Buffer.from(img)).stats();
    const [r, g, b] = stats.channels.map((c) => c.mean / 255);
    expect(Math.abs(r! - b!)).toBeLessThan(0.01);
    expect(Math.abs(g! - b!)).toBeLessThan(0.01);
    expect(b!).toBeGreaterThan(0.7);
  });

  it("applies explicit mesh renames", async () => {
    const doc = await new NodeIO().readBinary(new Uint8Array(fixture()));
    const report = await prepareGarment(doc, { rename: { Object_2: "Hoodie" } });
    expect(report.meshes[0]!.to).toBe("Hoodie");
  });
});

describe("prepareGarment — blend shapes", () => {
  it("bakes morph-target weights into the base geometry and removes the targets", async () => {
    const { Document } = await import("@gltf-transform/core");
    const doc = new Document();
    const buf = doc.createBuffer();
    const acc = (arr: number[]) =>
      doc.createAccessor().setType("VEC3").setArray(new Float32Array(arr)).setBuffer(buf);
    const prim = doc
      .createPrimitive()
      .setAttribute("POSITION", acc([0, 0, 0, 1, 0, 0, 0, 1, 0]))
      .setAttribute("NORMAL", acc([0, 0, 1, 0, 0, 1, 0, 0, 1]))
      .setAttribute(
        "TEXCOORD_0",
        doc
          .createAccessor()
          .setType("VEC2")
          .setArray(new Float32Array([0, 0, 1, 0, 0, 1]))
          .setBuffer(buf),
      )
      .addTarget(
        doc
          .createPrimitiveTarget()
          .setAttribute("POSITION", acc([0, 0.5, 0, 0, 0.5, 0, 0, 0.5, 0])),
      );
    const mesh = doc.createMesh("Body").addPrimitive(prim).setWeights([0.5]);
    doc.createScene().addChild(doc.createNode("Body").setMesh(mesh));

    const report = await prepareGarment(doc, { targetHeight: 1 });
    expect(report.morphTargetsBaked).toBe(1);
    const out = doc.getRoot().listMeshes()[0]!.listPrimitives()[0]!;
    expect(out.listTargets()).toHaveLength(0);
    // Weighted shift of +0.25 in y was applied before normalising height (1 / 1 = no scale).
    const ys = Array.from(
      { length: 3 },
      (_, i) => out.getAttribute("POSITION")!.getElement(i, [])[1]!,
    );
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1, 5);
  });
});
