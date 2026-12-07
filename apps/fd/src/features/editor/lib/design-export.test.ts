import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import { buildDesignZip, exportBaseName } from "./design-export";

describe("design export", () => {
  it("names files after the design in any script", () => {
    expect(exportBaseName("Миний UFE Hoodie!")).toBe("Миний-UFE-Hoodie");
    expect(exportBaseName("  ")).toBe("design");
  });

  it("zips the GLB and one PNG per captured side", () => {
    const png = `data:image/png;base64,${btoa("PNGDATA")}`;
    const zip = buildDesignZip(new Uint8Array([1, 2, 3]).buffer, {
      front: png,
      back: png,
      left: png,
      right: png,
    });
    const files = unzipSync(zip);
    expect(Object.keys(files).sort()).toEqual([
      "back.png",
      "design.glb",
      "front.png",
      "left.png",
      "right.png",
    ]);
    expect([...files["design.glb"]!]).toEqual([1, 2, 3]);
    expect(new TextDecoder().decode(files["front.png"])).toBe("PNGDATA");
  });
});
