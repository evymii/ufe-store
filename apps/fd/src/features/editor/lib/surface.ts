import * as THREE from "three";
import type { CameraPresets, CameraView, Vec2, Vec3 } from "@ums/shared";

/**
 * UV → surface lookups, used to turn an admin-defined placement spot (a UV point) into the same
 * mesh-local position + normal a click on the garment would produce. Pure functions over a
 * BufferGeometry so they are unit-testable without a renderer.
 */

export interface SurfacePoint {
  position: Vec3;
  normal: Vec3;
  /** The UV actually used: `uv` itself, or the nearest UV on the mesh when `uv` is in a gap. */
  uv: Vec2;
}

/** Rounded to `p` decimals; `|| 0` folds -0 into 0 so stored documents stay stable. */
const round = (n: number, p = 5) => Math.round(n * 10 ** p) / 10 ** p || 0;

/** Closest point to `p` on the 2D triangle abc, as barycentric weights [wa, wb, wc]. */
function closestBarycentric(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): { w: [number, number, number]; d2: number } {
  const v0x = bx - ax,
    v0y = by - ay,
    v1x = cx - ax,
    v1y = cy - ay,
    v2x = px - ax,
    v2y = py - ay;
  const den = v0x * v1y - v1x * v0y;
  if (Math.abs(den) > 1e-14) {
    const wb = (v2x * v1y - v1x * v2y) / den;
    const wc = (v0x * v2y - v2x * v0y) / den;
    const wa = 1 - wb - wc;
    if (wa >= -1e-9 && wb >= -1e-9 && wc >= -1e-9) return { w: [wa, wb, wc], d2: 0 };
  }
  // Outside (or degenerate): nearest point on one of the three edges.
  let best = { w: [1, 0, 0] as [number, number, number], d2: Infinity };
  const edges: [number, number, number, number, 0 | 1 | 2, 0 | 1 | 2][] = [
    [ax, ay, bx, by, 0, 1],
    [bx, by, cx, cy, 1, 2],
    [cx, cy, ax, ay, 2, 0],
  ];
  for (const [x0, y0, x1, y1, i0, i1] of edges) {
    const ex = x1 - x0,
      ey = y1 - y0;
    const len2 = ex * ex + ey * ey;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - x0) * ex + (py - y0) * ey) / len2)) : 0;
    const qx = x0 + ex * t,
      qy = y0 + ey * t;
    const d2 = (px - qx) ** 2 + (py - qy) ** 2;
    if (d2 < best.d2) {
      const w: [number, number, number] = [0, 0, 0];
      w[i0] = 1 - t;
      w[i1] += t;
      best = { w, d2 };
    }
  }
  return best;
}

/**
 * Mesh-local position and outward normal at `uv` on `geometry`. Picks the triangle whose UV
 * footprint contains `uv` (or the nearest one when `uv` falls between UV islands) and
 * interpolates within it. Returns null for geometry without positions or UVs.
 */
export function surfaceAtUv(geometry: THREE.BufferGeometry, uv: Vec2): SurfacePoint | null {
  const pos = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
  const tex = geometry.getAttribute("uv") as THREE.BufferAttribute | undefined;
  if (!pos || !tex) return null;
  const nor = geometry.getAttribute("normal") as THREE.BufferAttribute | undefined;
  const index = geometry.getIndex();
  const triCount = (index ? index.count : pos.count) / 3;
  const vid = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);

  let best: { tri: number; w: [number, number, number]; d2: number } | null = null;
  for (let t = 0; t < triCount; t++) {
    const a = vid(t, 0),
      b = vid(t, 1),
      c = vid(t, 2);
    const r = closestBarycentric(
      uv[0],
      uv[1],
      tex.getX(a),
      tex.getY(a),
      tex.getX(b),
      tex.getY(b),
      tex.getX(c),
      tex.getY(c),
    );
    if (!best || r.d2 < best.d2) best = { tri: t, ...r };
    if (r.d2 === 0) break;
  }
  if (!best) return null;

  const ids = [vid(best.tri, 0), vid(best.tri, 1), vid(best.tri, 2)];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const u = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  ids.forEach((id, k) => {
    const w = best!.w[k]!;
    p.addScaledVector(tmp.fromBufferAttribute(pos, id), w);
    if (nor) n.addScaledVector(tmp.fromBufferAttribute(nor, id), w);
    u.x += tex.getX(id) * w;
    u.y += tex.getY(id) * w;
  });

  // Geometric face normal (winding order) decides which side is "outside", as a click does.
  const va = new THREE.Vector3().fromBufferAttribute(pos, ids[0]!);
  const vb = new THREE.Vector3().fromBufferAttribute(pos, ids[1]!);
  const vc = new THREE.Vector3().fromBufferAttribute(pos, ids[2]!);
  const face = new THREE.Triangle(va, vb, vc).getNormal(new THREE.Vector3());
  if (n.lengthSq() < 1e-12) n.copy(face);
  n.normalize();
  if (n.dot(face) < 0) n.negate();

  return {
    position: [round(p.x), round(p.y), round(p.z)],
    normal: [round(n.x), round(n.y), round(n.z)],
    uv: [round(u.x), round(u.y)],
  };
}

/** The camera preset that looks most directly at a surface with this world-space normal. */
export function viewFacing(normal: Vec3, presets: CameraPresets): CameraView {
  let best: CameraView = "front";
  let bestDot = -Infinity;
  for (const [view, p] of Object.entries(presets) as [CameraView, CameraPresets[CameraView]][]) {
    const d = new THREE.Vector3(
      p.position[0] - p.target[0],
      0,
      p.position[2] - p.target[2],
    ).normalize();
    const dot = d.x * normal[0] + d.z * normal[2];
    if (dot > bestDot) {
      bestDot = dot;
      best = view;
    }
  }
  return best;
}
