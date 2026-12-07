import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CAMERA_PRESETS,
  validateDesignAgainstConfig,
  type ProductConfiguration,
} from "@ums/shared";
import { useEditorStore, resolveRegion, type SurfaceHit } from "./editor-store";

const config: ProductConfiguration = {
  productId: "p1",
  productSlug: "hoodie",
  productName: "Hoodie",
  version: 1,
  publishedAt: "2026-01-01T00:00:00.000Z",
  model: {
    id: "m",
    version: 1,
    url: "x.glb",
    meshNames: ["Body", "LeftSleeve"],
    cameraPresets: DEFAULT_CAMERA_PRESETS,
  },
  zones: [
    {
      key: "body",
      label: "Body",
      meshNames: ["Body"],
      defaultColorId: "navy",
      colorIds: ["navy", "white", "red"],
    },
  ],
  tools: { colors: true, logos: true, text: true },
  logos: [
    {
      id: "l1",
      name: "Crest",
      description: null,
      url: "c.svg",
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
    { id: "white", name: "White", hex: "#F4F4F2" },
    { id: "red", name: "Red", hex: "#9E1B32" },
  ],
  regions: [
    {
      id: "front",
      key: "front",
      label: "Front",
      meshName: "Body",
      uvMin: [0.15, 0.4],
      uvMax: [0.35, 0.9],
      allowedTypes: ["logo", "text"],
      maxElements: 2,
    },
    {
      id: "sleeve",
      key: "sleeve",
      label: "Sleeve",
      meshName: "LeftSleeve",
      uvMin: [0.3, 0.1],
      uvMax: [0.7, 0.9],
      allowedTypes: ["text"],
      maxElements: 1,
    },
  ],
  limits: {
    maxElements: 3,
    maxTextLength: 20,
    maxTextLines: 2,
    logoWidthCm: { min: 4, max: 20, default: 10 },
    textSizeCm: { min: 1, max: 8, default: 3 },
  },
};

const hit = (over: Partial<SurfaceHit> = {}): SurfaceHit => ({
  meshName: "Body",
  position: [0, 0.4, 0.14],
  normal: [0, 0, 1],
  uv: [0.25, 0.6],
  ...over,
});

const s = () => useEditorStore.getState();

describe("editor store", () => {
  beforeEach(() => {
    useEditorStore.getState().init(config);
  });

  it("initialises an empty design with default zone colours", () => {
    expect(s().doc?.zoneColors).toEqual({ body: "navy" });
    expect(s().doc?.elements).toEqual([]);
    expect(s().past).toHaveLength(0);
  });

  it("changes zone colours only to permitted colours, with undo/redo", () => {
    s().setZoneColor("body", "pink");
    expect(s().doc?.zoneColors.body).toBe("navy");
    s().setZoneColor("body", "red");
    expect(s().doc?.zoneColors.body).toBe("red");
    s().undo();
    expect(s().doc?.zoneColors.body).toBe("navy");
    s().redo();
    expect(s().doc?.zoneColors.body).toBe("red");
    expect(s().dirty).toBe(true);
  });

  it("runs the placing state machine and creates a valid logo element", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    expect(s().interaction).toEqual({ mode: "placing", pending: { type: "logo", logoId: "l1" } });
    expect(s().placeAt(hit())).toBe(true);
    expect(s().interaction.mode).toBe("idle");
    const el = s().doc!.elements[0]!;
    expect(el).toMatchObject({
      type: "logo",
      regionId: "front",
      widthCm: 10,
      tintColorId: "white",
    });
    expect(s().selectedId).toBe(el.id);
    expect(validateDesignAgainstConfig(s().doc!, config)).toEqual([]);
  });

  it("rejects placement outside permitted regions and wrong element types", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    expect(s().placeAt(hit({ uv: [0.8, 0.5] }))).toBe(false);
    expect(s().placeAt(hit({ meshName: "LeftSleeve", uv: [0.5, 0.5] }))).toBe(false); // sleeve is text-only
    expect(s().notice?.tone).toBe("error");
    expect(s().interaction.mode).toBe("placing");
    expect(s().doc?.elements).toHaveLength(0);
  });

  it("enforces region capacity and the design element limit", () => {
    for (let i = 0; i < 2; i++) {
      s().beginPlacing({ type: "logo", logoId: "l1" });
      expect(s().placeAt(hit())).toBe(true);
    }
    s().beginPlacing({ type: "logo", logoId: "l1" });
    expect(s().placeAt(hit())).toBe(false); // front full
    s().beginPlacing({ type: "text" });
    expect(s().placeAt(hit({ meshName: "LeftSleeve", uv: [0.5, 0.5] }))).toBe(true);
    s().beginPlacing({ type: "text" });
    expect(s().interaction.mode).toBe("idle"); // maxElements (3) reached
  });

  it("coalesces rapid slider updates into one history entry", () => {
    vi.useFakeTimers();
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit());
    const id = s().selectedId!;
    const before = s().past.length;
    for (const w of [11, 12, 13, 14]) s().updateElement(id, { widthCm: w }, "width");
    expect(s().past.length).toBe(before + 1);
    vi.advanceTimersByTime(1000);
    s().updateElement(id, { widthCm: 15 }, "width");
    expect(s().past.length).toBe(before + 2);
    s().undo();
    expect((s().doc!.elements[0] as { widthCm: number }).widthCm).toBe(14);
    vi.useRealTimers();
  });

  it("drags as a single history entry and only into valid regions", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit());
    const id = s().selectedId!;
    const before = s().past.length;
    s().startDrag(id);
    expect(s().interaction).toEqual({ mode: "dragging", elementId: id });
    s().endDrag(hit({ uv: [0.3, 0.8], position: [0.05, 0.5, 0.13] }));
    expect(s().past.length).toBe(before + 1);
    expect(s().doc!.elements[0]!.uv).toEqual([0.3, 0.8]);
    s().startDrag(id);
    s().endDrag(hit({ uv: [0.9, 0.9] }));
    expect(s().doc!.elements[0]!.uv).toEqual([0.3, 0.8]);
  });

  it("reorders, duplicates, locks and deletes layers", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit());
    const a = s().selectedId!;
    s().beginPlacing({ type: "text" });
    s().placeAt(hit({ uv: [0.2, 0.5] }));
    const b = s().selectedId!;
    s().moveLayer(b, "bottom");
    expect(s().doc!.elements.map((e) => e.id)).toEqual([b, a]);
    // Drag in the layers panel: top first → bottom-first stack, one undo step.
    s().setLayerOrder([b, a]);
    expect(s().doc!.elements.map((e) => e.id)).toEqual([a, b]);
    s().setLayerOrder([b]); // stale list: ignored
    expect(s().doc!.elements.map((e) => e.id)).toEqual([a, b]);
    s().undo();
    expect(s().doc!.elements.map((e) => e.id)).toEqual([b, a]);
    s().redo();
    s().duplicateElement(a); // front region full (2) → refused
    expect(s().doc!.elements).toHaveLength(2);
    s().updateElement(a, { locked: true });
    s().startDrag(a);
    expect(s().interaction.mode).toBe("idle");
    s().select(a);
    s().removeElement(a);
    expect(s().doc!.elements.map((e) => e.id)).toEqual([b]);
    expect(s().selectedId).toBe(null);
  });

  it("resolveRegion reports which areas are allowed", () => {
    const { region, reason } = resolveRegion(
      config,
      s().doc!,
      { meshName: "Body", uv: [0.9, 0.9] },
      "text",
    );
    expect(region).toBeNull();
    expect(reason).toContain("Front, Sleeve");
  });
});

describe("fitLogoWidthCm", () => {
  const limits = { min: 4, max: 28, default: 12 };
  it("keeps the default on wide parts and unknown thickness", async () => {
    const { fitLogoWidthCm } = await import("./editor-store");
    expect(fitLogoWidthCm(undefined, limits)).toBe(12);
    expect(fitLogoWidthCm(0.25, limits)).toBe(12); // body
  });
  it("shrinks to fit narrow parts, never below the minimum", async () => {
    const { fitLogoWidthCm } = await import("./editor-store");
    expect(fitLogoWidthCm(0.08, limits)).toBe(7); // cuff ≈ 8 cm across
    expect(fitLogoWidthCm(0.02, limits)).toBe(4);
  });
  it("fits the logo height into short bands such as a waistband", async () => {
    const { fitLogoWidthCm } = await import("./editor-store");
    // 7.5 cm tall band, square logo → ≈ 6.5 cm; a 3:1 wordmark can be wider.
    expect(fitLogoWidthCm(0.25, limits, { verticalRoom: 0.075, aspectRatio: 1 })).toBe(6.5);
    expect(fitLogoWidthCm(0.25, limits, { verticalRoom: 0.075, aspectRatio: 3.5 })).toBe(12);
  });
});

describe("one-tap spots", () => {
  beforeEach(() => {
    useEditorStore.getState().init(config);
  });

  it("uses a spot's suggested logo width, clamped to the product limits", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    expect(s().placeAt(hit(), { widthCm: 9 })).toBe(true);
    expect(s().doc!.elements[0]).toMatchObject({ type: "logo", widthCm: 9 });
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit(), { widthCm: 60 });
    expect(s().doc!.elements[1]).toMatchObject({ widthCm: 20 });
  });

  it("tints a new logo with the permitted colour that contrasts most with the garment", async () => {
    const { contrastingColorId } = await import("./editor-store");
    const doc = s().doc!;
    expect(contrastingColorId(config, doc, "Body", ["navy", "white", "red"])).toBe("white");
    expect(
      contrastingColorId(config, { ...doc, zoneColors: { body: "white" } }, "Body", [
        "navy",
        "white",
      ]),
    ).toBe("navy");
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit());
    expect(s().doc!.elements[0]).toMatchObject({ tintColorId: "white" });
  });

  it("moves an element to a new surface point in one undoable step", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit());
    const id = s().doc!.elements[0]!.id;
    expect(
      s().moveElement(id, hit({ uv: [0.3, 0.8], position: [0.05, 0.5, 0.14] }), { widthCm: 8 }),
    ).toBe(true);
    expect(s().doc!.elements[0]).toMatchObject({ uv: [0.3, 0.8], widthCm: 8 });
    s().undo();
    expect(s().doc!.elements[0]).toMatchObject({ uv: [0.25, 0.6], widthCm: 10 });
  });

  it("refuses to move into a region that does not take the type, with a notice", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit());
    const id = s().doc!.elements[0]!.id;
    const sleeve = hit({ meshName: "LeftSleeve", uv: [0.5, 0.5] });
    expect(s().moveElement(id, sleeve, {})).toBe(false);
    expect(s().notice?.tone).toBe("error");
    expect(s().doc!.elements[0]!.regionId).toBe("front");
  });

  it("does not move locked elements", () => {
    s().beginPlacing({ type: "logo", logoId: "l1" });
    s().placeAt(hit());
    const id = s().doc!.elements[0]!.id;
    s().updateElement(id, { locked: true });
    expect(s().moveElement(id, hit({ uv: [0.3, 0.8] }))).toBe(false);
  });
});

describe("spotOptions", () => {
  beforeEach(() => {
    useEditorStore.getState().init(config);
  });

  it("offers admin spots, or the region centre when a region has none, with capacity", async () => {
    const { spotOptions } = await import("./spots");
    const withSpots: ProductConfiguration = {
      ...config,
      regions: config.regions.map((r) =>
        r.id === "front"
          ? {
              ...r,
              anchors: [
                { key: "leftChest", label: "Зүүн цээж", uv: [0.3, 0.8], widthCm: 9 },
                { key: "centre", label: "Төв", uv: [0.25, 0.6], widthCm: null },
              ],
            }
          : r,
      ),
    };
    const doc = s().doc!;
    expect(spotOptions(withSpots, doc, "logo").map((o) => o.spot.label)).toEqual([
      "Зүүн цээж",
      "Төв",
    ]);
    const text = spotOptions(withSpots, doc, "text");
    expect(text.map((o) => o.spot.label)).toEqual(["Зүүн цээж", "Төв", "Sleeve"]);
    expect(text[2]!.spot.uv).toEqual([0.5, 0.5]);

    const full = {
      ...doc,
      elements: [
        { id: "taken", type: "text", regionId: "sleeve" } as (typeof doc.elements)[number],
      ],
    };
    const sleeve = spotOptions(withSpots, full, "text").find((o) => o.region.id === "sleeve")!;
    expect(sleeve.full).toBe(true);
  });
});
