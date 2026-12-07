import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { setPngDpi } from "./print-files";

// 1×1 transparent PNG (as produced by canvas.toBlob, without pHYs).
const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);

const chunkTypes = (png: Uint8Array) => {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const types: string[] = [];
  for (let o = 8; o + 8 <= png.length; o += 12 + v.getUint32(o))
    types.push(String.fromCharCode(...png.subarray(o + 4, o + 8)));
  return types;
};

describe("setPngDpi", () => {
  it("declares the print resolution right after IHDR, with a valid CRC", () => {
    const out = setPngDpi(PNG, 300);
    expect(chunkTypes(out)).toEqual(["IHDR", "pHYs", "IDAT", "IEND"]);
    const v = new DataView(out.buffer);
    const at = 8 + 25; // signature + IHDR chunk
    expect(v.getUint32(at)).toBe(9);
    expect(v.getUint32(at + 8)).toBe(11811); // 300 DPI in pixels per metre
    expect(out[at + 16]).toBe(1);
    // CRC of "pHYs" + data, checked against zlib's implementation.
    expect(v.getUint32(at + 17)).toBe(crc32(out.subarray(at + 4, at + 17)));
  });

  it("replaces an existing pHYs chunk instead of adding a second one", () => {
    const twice = setPngDpi(setPngDpi(PNG, 72), 300);
    expect(chunkTypes(twice).filter((t) => t === "pHYs")).toHaveLength(1);
    expect(new DataView(twice.buffer).getUint32(8 + 25 + 8)).toBe(11811);
  });
});
