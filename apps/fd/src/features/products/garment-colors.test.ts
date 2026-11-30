import { describe, expect, it } from "vitest";
import type { ProductConfiguration } from "@ums/shared";
import {
  blankZoneColors,
  defaultGarmentColorId,
  garmentColorOptions,
  zoneColorsFor,
} from "./garment-colors";

const zone = (key: string, defaultColorId: string, colorIds: string[]) => ({
  key,
  label: key,
  meshNames: [key],
  defaultColorId,
  colorIds,
});

const config = {
  tools: { colors: true, logos: true, text: true },
  colors: [
    { id: "white", name: "White", hex: "#fff" },
    { id: "gold", name: "Gold", hex: "#c90" },
    { id: "navy", name: "Navy", hex: "#124" },
    { id: "red", name: "Crimson", hex: "#912" },
  ],
  zones: [
    zone("body", "white", ["white", "navy", "red"]),
    zone("sleeves", "white", ["white", "navy"]),
    zone("lining", "gold", ["gold", "white", "navy"]),
  ],
} as unknown as ProductConfiguration;

describe("garment colours", () => {
  it("offers the primary zone's palette in palette order", () => {
    expect(garmentColorOptions(config).map((c) => c.id)).toEqual(["white", "navy", "red"]);
    expect(defaultGarmentColorId(config)).toBe("white");
  });

  it("recolours the shell and leaves accents alone", () => {
    expect(zoneColorsFor(config, "navy")).toEqual({
      body: "navy",
      sleeves: "navy",
      lining: "gold",
    });
  });

  it("keeps a zone at its default when the colour is not allowed there", () => {
    expect(zoneColorsFor(config, "red")).toEqual({ body: "red", sleeves: "white", lining: "gold" });
    expect(zoneColorsFor(config, "nope")).toEqual(zoneColorsFor(config, null));
  });

  it("offers nothing when colour changes are disabled", () => {
    const locked = { ...config, tools: { ...config.tools, colors: false } };
    expect(garmentColorOptions(locked)).toEqual([]);
    expect(zoneColorsFor(locked, "navy")).toEqual({
      body: "white",
      sleeves: "white",
      lining: "gold",
    });
  });
});

describe("blankZoneColors", () => {
  it("puts every zone in its lightest permitted colour", () => {
    const cfg = {
      ...config,
      zones: [
        zone("body", "navy", ["navy", "white", "red"]),
        zone("trim", "gold", ["gold", "navy"]),
      ],
    } as unknown as ProductConfiguration;
    expect(blankZoneColors(cfg)).toEqual({ body: "white", trim: "gold" });
  });
});
