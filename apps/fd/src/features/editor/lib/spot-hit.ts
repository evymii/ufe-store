import * as THREE from "three";
import type { Vec2, Vec3 } from "@ums/shared";
import type { GarmentMesh } from "../components/garment";
import type { SurfaceHit } from "../state/editor-store";
import { useViewStore } from "../state/editor-store";
import { measureThickness, measureVerticalRoom } from "./placement";
import { surfaceAtUv } from "./surface";

/**
 * The garment meshes currently on screen, by name. Filled by <Garment> so UI outside the canvas
 * (spot buttons) can resolve a placement spot to a surface point without a raycast. Holds
 * Three.js objects, so it deliberately lives outside the (serialisable) editor store.
 */
const meshes = new Map<string, GarmentMesh>();

export function registerGarmentMeshes(list: readonly GarmentMesh[]) {
  meshes.clear();
  for (const m of list) meshes.set(m.name, m);
  useViewStore.setState({ garmentReady: meshes.size > 0 });
  return () => {
    for (const m of list) if (meshes.get(m.name) === m) meshes.delete(m.name);
    useViewStore.setState({ garmentReady: meshes.size > 0 });
  };
}

export interface SpotHit extends SurfaceHit {
  /** Outward normal in world space (for choosing a camera view). */
  worldNormal: Vec3;
}

/** Surface hit for a UV spot on a named mesh, measured like a click; null if not loaded. */
export function spotHit(meshName: string, uv: Vec2): SpotHit | null {
  const m = meshes.get(meshName);
  if (!m) return null;
  const s = surfaceAtUv(m.geometry, uv);
  if (!s) return null;

  const probe = new THREE.Mesh(m.geometry);
  probe.matrixAutoUpdate = false;
  probe.matrix.copy(m.matrix);
  probe.matrixWorld.copy(m.matrix);
  const worldPoint = new THREE.Vector3(...s.position).applyMatrix4(m.matrix);
  const worldNormal = new THREE.Vector3(...s.normal)
    .applyMatrix3(new THREE.Matrix3().getNormalMatrix(m.matrix))
    .normalize();

  return {
    meshName,
    position: s.position,
    normal: s.normal,
    uv: s.uv,
    thickness: measureThickness(probe, worldPoint, worldNormal),
    verticalRoom: measureVerticalRoom(probe, worldPoint, worldNormal),
    worldNormal: [worldNormal.x, worldNormal.y, worldNormal.z],
  };
}
