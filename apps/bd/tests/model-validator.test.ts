import { describe, expect, it } from "vitest";
import { Document, NodeIO } from "@gltf-transform/core";
import { validateGlb } from "../src/modules/models/model-validator";
import { seedAsset } from "./helpers";

async function glbWith(build: (doc: Document) => void) {
  const doc = new Document();
  doc.createBuffer();
  build(doc);
  return new NodeIO().writeBinary(doc);
}

describe("GLB model validator", () => {
  it("accepts the reference hoodie", async () => {
    const report = await validateGlb(seedAsset("hoodie.glb"));
    expect(report.ok).toBe(true);
    expect(report.meshes.every((m) => m.hasUVs && m.hasNormals)).toBe(true);
    const height = report.boundingBox!.max[1] - report.boundingBox!.min[1];
    expect(height).toBeGreaterThan(0.5);
    expect(height).toBeLessThan(1.5);
  });

  it("reports missing UVs, normals and required meshes", async () => {
    const glb = await glbWith((doc) => {
      const buf = doc.getRoot().listBuffers()[0]!;
      const pos = doc
        .createAccessor()
        .setType("VEC3")
        .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
        .setBuffer(buf);
      const mesh = doc
        .createMesh("Sleeve")
        .addPrimitive(doc.createPrimitive().setAttribute("POSITION", pos));
      doc.createScene().addChild(doc.createNode("Sleeve").setMesh(mesh));
    });
    const report = await validateGlb(glb);
    expect(report.ok).toBe(false);
    expect(report.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("no vertex normals"),
        expect.stringContaining("no UV"),
        expect.stringContaining("“Body” or “Front” is missing"),
      ]),
    );
  });

  it("fails gracefully on garbage", async () => {
    const report = await validateGlb(Buffer.from("glTF garbage"));
    expect(report.ok).toBe(false);
  });
});
