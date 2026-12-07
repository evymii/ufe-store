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

  it("accepts any product shape; missing UVs and normals are warnings", async () => {
    // A one-part bottle: no garment part names, no normals, no UVs.
    const glb = await glbWith((doc) => {
      const buf = doc.getRoot().listBuffers()[0]!;
      const pos = doc
        .createAccessor()
        .setType("VEC3")
        .setArray(new Float32Array([0, 0, 0, 0.1, 0, 0, 0, 0.25, 0]))
        .setBuffer(buf);
      const mesh = doc
        .createMesh("Bottle")
        .addPrimitive(doc.createPrimitive().setAttribute("POSITION", pos));
      doc.createScene().addChild(doc.createNode("Bottle").setMesh(mesh));
    });
    const report = await validateGlb(glb);
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("no vertex normals"),
        expect.stringContaining("no UV"),
      ]),
    );
  });

  it("rejects a file with nothing to show", async () => {
    const report = await validateGlb(await glbWith((doc) => void doc.createScene()));
    expect(report.ok).toBe(false);
    expect(report.errors).toEqual(["The file contains no meshes"]);
  });

  it("fails gracefully on garbage", async () => {
    const report = await validateGlb(Buffer.from("glTF garbage"));
    expect(report.ok).toBe(false);
  });
});
