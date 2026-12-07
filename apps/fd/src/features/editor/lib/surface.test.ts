import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DEFAULT_CAMERA_PRESETS } from "@ums/shared";
import { surfaceAtUv, viewFacing } from "./surface";

describe("surfaceAtUv", () => {
  // 1 × 2 plane in XY facing +Z; UV (0,0) is bottom-left, (1,1) top-right.
  const plane = new THREE.PlaneGeometry(1, 2);

  it("maps a UV point to the matching mesh-local position and outward normal", () => {
    const s = surfaceAtUv(plane, [0.75, 0.25])!;
    expect(s.position[0]).toBeCloseTo(0.25);
    expect(s.position[1]).toBeCloseTo(-0.5);
    expect(s.position[2]).toBeCloseTo(0);
    expect(s.normal).toEqual([0, 0, 1]);
    expect(s.uv).toEqual([0.75, 0.25]);
  });

  it("snaps to the nearest surface when the UV lies outside every triangle", () => {
    const s = surfaceAtUv(plane, [1.4, 0.5])!;
    expect(s.uv[0]).toBeCloseTo(1);
    expect(s.position[0]).toBeCloseTo(0.5);
  });

  it("works on non-indexed geometry and flips normals to the face side", () => {
    const g = plane.toNonIndexed();
    // Inverted vertex normals must not point into the garment.
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setZ(i, -1);
    expect(surfaceAtUv(g, [0.5, 0.5])!.normal).toEqual([0, 0, 1]);
  });

  it("returns null without UVs", () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    expect(surfaceAtUv(g, [0.5, 0.5])).toBeNull();
  });
});

describe("viewFacing", () => {
  it("picks the camera preset that faces the surface", () => {
    expect(viewFacing([0, 0, 1], DEFAULT_CAMERA_PRESETS)).toBe("front");
    expect(viewFacing([0, 0.2, -0.9], DEFAULT_CAMERA_PRESETS)).toBe("back");
    expect(viewFacing([-1, 0, 0], DEFAULT_CAMERA_PRESETS)).toBe("left");
    expect(viewFacing([0.9, 0, 0.3], DEFAULT_CAMERA_PRESETS)).toBe("right");
  });
});
