import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { decalEuler, intersectionToHit } from "./placement";

describe("placement math", () => {
  it("orients the projector along the surface normal", () => {
    const e = decalEuler([0, 0.5, 0.14], [0, 0, 1], 0);
    const z = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...e));
    expect(z.x).toBeCloseTo(0);
    expect(z.z).toBeCloseTo(1);
    const x = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(...e));
    expect(x.x).toBeCloseTo(1); // upright, unmirrored when viewed from +z
  });

  it("applies rotation around the normal", () => {
    const e = decalEuler([0, 0, 0], [0, 0, 1], 90);
    const x = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(...e));
    expect(x.y).toBeCloseTo(1);
  });

  it("handles vertical normals without NaN", () => {
    const e = decalEuler([0, 1, 0], [0, 1, 0], 0);
    expect(e.every(Number.isFinite)).toBe(true);
  });

  it("converts raycast hits to mesh-local data and rejects back faces", () => {
    const geom = new THREE.PlaneGeometry(1, 1);
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.name = "Body";
    mesh.position.set(0, 1, 0);
    mesh.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(0.1, 1.2, 2), new THREE.Vector3(0, 0, -1));
    const [front] = ray.intersectObject(mesh);
    const hit = intersectionToHit(front!, ray.ray.direction)!;
    expect(hit.meshName).toBe("Body");
    expect(hit.position[0]).toBeCloseTo(0.1);
    expect(hit.position[1]).toBeCloseTo(0.2); // local space
    expect(hit.normal).toEqual([0, 0, 1]);
    expect(hit.uv[0]).toBeCloseTo(0.6);

    const back = new THREE.Raycaster(new THREE.Vector3(0, 1, -2), new THREE.Vector3(0, 0, 1));
    const [behind] = back.intersectObject(mesh);
    expect(intersectionToHit(behind!, back.ray.direction)).toBeNull();
  });
});
