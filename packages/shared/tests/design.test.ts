import { describe, expect, it } from "vitest";
import {
  DEFAULT_CAMERA_PRESETS,
  DEFAULT_LIMITS,
  createEmptyDesign,
  designDocumentSchema,
  isUvInRegion,
  validateDesignAgainstConfig,
  type DesignDocument,
  type ProductConfiguration,
} from "../src";

const config: ProductConfiguration = {
  productId: "p1",
  productSlug: "hoodie",
  productName: "Hoodie",
  version: 3,
  publishedAt: "2026-01-01T00:00:00.000Z",
  model: {
    id: "m1",
    version: 1,
    url: "x.glb",
    meshNames: ["Body"],
    cameraPresets: DEFAULT_CAMERA_PRESETS,
  },
  zones: [
    {
      key: "body",
      label: "Body",
      meshNames: ["Body"],
      defaultColorId: "navy",
      colorIds: ["navy", "white"],
    },
  ],
  tools: { colors: true, logos: true, text: true },
  logos: [
    {
      id: "l1",
      name: "Crest",
      description: null,
      url: "l.svg",
      aspectRatio: 1,
      tintable: true,
      colorIds: ["white"],
    },
  ],
  fonts: [
    {
      id: "f1",
      family: "Oswald",
      displayName: "Varsity",
      weight: 600,
      style: "normal",
      url: "f.woff2",
    },
  ],
  colors: [
    { id: "navy", name: "Navy", hex: "#14213D" },
    { id: "white", name: "White", hex: "#FFFFFF" },
  ],
  regions: [
    {
      id: "r1",
      key: "front",
      label: "Front",
      meshName: "Body",
      uvMin: [0.2, 0.4],
      uvMax: [0.3, 0.9],
      allowedTypes: ["logo"],
      maxElements: 1,
    },
  ],
  limits: DEFAULT_LIMITS,
};

const logo = (over: Partial<DesignDocument["elements"][number]> = {}) =>
  ({
    id: "a",
    type: "logo",
    logoId: "l1",
    tintColorId: null,
    widthCm: 10,
    regionId: "r1",
    meshName: "Body",
    position: [0, 0, 0],
    normal: [0, 0, 1],
    uv: [0.25, 0.5],
    rotation: 0,
    opacity: 1,
    hidden: false,
    locked: false,
    ...over,
  }) as DesignDocument["elements"][number];

describe("design documents", () => {
  it("creates an empty design with zone defaults that round-trips through the schema", () => {
    const doc = createEmptyDesign(config, new Date("2026-02-02T00:00:00Z"));
    expect(doc.zoneColors).toEqual({ body: "navy" });
    expect(doc.configVersion).toBe(3);
    const roundTrip = designDocumentSchema.parse(JSON.parse(JSON.stringify(doc)));
    expect(roundTrip).toEqual(doc);
    expect(validateDesignAgainstConfig(doc, config)).toEqual([]);
  });

  it("rejects malformed documents structurally", () => {
    const doc = createEmptyDesign(config);
    expect(designDocumentSchema.safeParse({ ...doc, schemaVersion: 2 }).success).toBe(false);
    expect(designDocumentSchema.safeParse({ ...doc, elements: [{ type: "image" }] }).success).toBe(
      false,
    );
  });

  it("enforces configuration rules", () => {
    const doc = createEmptyDesign(config);
    const issues = (d: DesignDocument) =>
      validateDesignAgainstConfig(d, config).map((i) => i.message);

    expect(issues({ ...doc, elements: [logo()] })).toEqual([]);
    expect(issues({ ...doc, elements: [logo({ uv: [0.5, 0.5] })] })).toEqual([
      expect.stringContaining("гадуур"),
    ]);
    expect(issues({ ...doc, elements: [logo({ widthCm: 99 } as never)] })).toEqual([
      expect.stringContaining("Логоны хэмжээ"),
    ]);
    expect(issues({ ...doc, elements: [logo({ tintColorId: "navy" } as never)] })).toEqual([
      expect.stringContaining("хэрэглэх боломжгүй"),
    ]);
    expect(issues({ ...doc, elements: [logo(), logo({ id: "b" })] })).toEqual([
      expect.stringContaining("хамгийн ихдээ 1"),
    ]);
    expect(issues({ ...doc, elements: [logo(), logo()] })).toContain("Давхаргын давхардсан дугаар");
    expect(issues({ ...doc, zoneColors: { body: "pink" } })).toEqual([
      expect.stringContaining("байхгүй"),
    ]);
    expect(issues({ ...doc, configVersion: 2 })).toEqual([expect.stringContaining("v2")]);

    const text = {
      ...logo(),
      type: "text",
      text: "HELLO",
      fontId: "f1",
      colorId: "white",
      sizeCm: 3,
      letterSpacing: 0,
      lineHeight: 1.1,
      align: "center",
    } as unknown as DesignDocument["elements"][number];
    expect(issues({ ...doc, elements: [text] })).toEqual([
      expect.stringContaining("бичээс байрлуулах боломжгүй"),
    ]);
  });

  it("checks uv bounds inclusively", () => {
    const r = { uvMin: [0.2, 0.4] as [number, number], uvMax: [0.3, 0.9] as [number, number] };
    expect(isUvInRegion([0.2, 0.4], r)).toBe(true);
    expect(isUvInRegion([0.3, 0.9], r)).toBe(true);
    expect(isUvInRegion([0.31, 0.5], r)).toBe(false);
  });
});
