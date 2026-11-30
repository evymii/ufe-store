/**
 * Procedural "ghost mannequin" pullover hoodie, size M — the reference garment model.
 *
 *   pnpm --filter @ums/backend generate:hoodie
 *
 * Output: prisma/seed-assets/hoodie.glb (validated before writing).
 *
 * Construction (all units metres, Y-up, standing on y = 0, centred on X, front faces +Z):
 *
 *   Body         front + back panels with side seams, blouson above the waistband, dropped
 *                shoulders, irregular drape/gather folds
 *   Pocket       kangaroo pocket with 6 mm stand-off and stitched edges
 *   LeftSleeve   tapered sleeves with elbow crease and gathering above the cuff
 *   RightSleeve
 *   Cuffs        knit-ribbed cuffs with a turned lip (real geometry, not a texture)
 *   Waistband    knit-ribbed waistband with a turned lip
 *   Hood         two-panel hood (centre-back seam), collar into the neckline, rolled
 *                drawstring channel around the face opening
 *   HoodLining   inner layer of the hood
 *   Drawstrings  flat cords hanging from the eyelets
 *   Aglets       metal eyelets and cord tips
 *
 * UV layout — chosen for printing:
 *   Body: front panel island centred at u = 0.25, back panel at u = 0.75, both at a uniform
 *   1.48 m per UV unit (isotropic), so placement regions are real-world rectangles:
 *     u = 0.25 ± x/1.48 (front), 0.75 ± x/1.48 (back),  v = 0.02 + (y − 0.055)/1.48
 *   Sleeves: u around the arm (underarm seam at u = 0/1, outer side u = 0.5), v from shoulder (0)
 *   to cuff (1).
 *
 * Every fabric mesh carries a generated tangent-space normal map (fleece grain, seams,
 * topstitching). Base colours are neutral; the configurator recolours per zone.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Document, NodeIO, type Texture } from "@gltf-transform/core";
import { EXTMeshoptCompression, EXTTextureWebP } from "@gltf-transform/extensions";
import { reorder } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import * as THREE from "three";
import { validateGlb } from "../src/modules/models/model-validator";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, "../prisma/seed-assets/hoodie.glb");

/* ============================================================================================
 * Math helpers
 * ==========================================================================================*/

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const se = (t: number, n: number) => Math.sign(t) * Math.pow(Math.abs(t), 2 / n);

function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Smooth value noise in [0, 1]. */
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  const xf = x - xi,
    yf = y - yi,
    zf = z - zi;
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf),
    w = zf * zf * (3 - 2 * zf);
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u),
    x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u),
    x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}
function fbm(x: number, y: number, z: number, octaves = 3) {
  let sum = 0,
    amp = 0.5,
    f = 1,
    norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * f, y * f, z * f);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/** Natural cubic spline through (xs, ys); xs ascending. */
function spline(xs: number[], ys: number[]) {
  const n = xs.length;
  const h = xs.slice(1).map((x, i) => x - xs[i]!);
  const alpha = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++)
    alpha[i] = (3 / h[i]!) * (ys[i + 1]! - ys[i]!) - (3 / h[i - 1]!) * (ys[i]! - ys[i - 1]!);
  const l = new Array(n).fill(1),
    mu = new Array(n).fill(0),
    z = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    l[i] = 2 * (xs[i + 1]! - xs[i - 1]!) - h[i - 1]! * mu[i - 1];
    mu[i] = h[i]! / l[i];
    z[i] = (alpha[i] - h[i - 1]! * z[i - 1]) / l[i];
  }
  const c = new Array(n).fill(0),
    b = new Array(n).fill(0),
    d = new Array(n).fill(0);
  for (let j = n - 2; j >= 0; j--) {
    c[j] = z[j] - mu[j] * c[j + 1];
    b[j] = (ys[j + 1]! - ys[j]!) / h[j]! - (h[j]! * (c[j + 1] + 2 * c[j])) / 3;
    d[j] = (c[j + 1] - c[j]) / (3 * h[j]!);
  }
  return (x: number) => {
    let i = n - 2;
    for (let k = 0; k < n - 1; k++)
      if (x <= xs[k + 1]!) {
        i = k;
        break;
      }
    const dx = clamp(x, xs[0]!, xs[n - 1]!) - xs[i]!;
    return ys[i]! + b[i] * dx + c[i] * dx * dx + d[i] * dx * dx * dx;
  };
}

/* ============================================================================================
 * Mesh building
 * ==========================================================================================*/

type P3 = [number, number, number];

class Part {
  positions: number[] = [];
  uvs: number[] = [];
  indices: number[] = [];
  /** Function returning a point that the part's visible side faces away from. */
  constructor(public inside: (p: THREE.Vector3) => THREE.Vector3) {}

  /** Grid of (rows+1)×(cols+1) vertices from fn(i/cols, j/rows). */
  grid(rows: number, cols: number, fn: (u: number, v: number) => { p: P3; uv: [number, number] }) {
    const base = this.positions.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const { p, uv } = fn(i / cols, j / rows);
        this.positions.push(...p);
        this.uvs.push(...uv);
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = base + j * (cols + 1) + i,
          b = a + 1,
          c = a + cols + 1,
          d = c + 1;
        this.indices.push(a, b, d, a, d, c);
      }
  }
}

/** Merges parts into one indexed geometry with outward-oriented, crease-aware smooth normals. */
function buildGeometry(parts: Part[]) {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  for (const part of parts) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(part.positions, 3));
    geo.setIndex(part.indices);
    geo.computeVertexNormals();
    const normals = geo.getAttribute("normal");
    let votes = 0;
    const p = new THREE.Vector3(),
      n = new THREE.Vector3();
    for (let i = 0; i < normals.count; i += 5) {
      p.fromArray(part.positions, i * 3);
      n.fromBufferAttribute(normals, i);
      votes += n.dot(p.clone().sub(part.inside(p))) >= 0 ? 1 : -1;
    }
    const flip = votes < 0;
    const offset = positions.length / 3;
    positions.push(...part.positions);
    uvs.push(...part.uvs);
    for (let i = 0; i < part.indices.length; i += 3) {
      const [a, b, c] = [part.indices[i]!, part.indices[i + 1]!, part.indices[i + 2]!];
      indices.push(offset + a, offset + (flip ? c : b), offset + (flip ? b : c));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Weld normals of coincident vertices (UV seams, panel seams) unless they form a crease.
  const normal = geo.getAttribute("normal") as THREE.BufferAttribute;
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < positions.length / 3; i++) {
    const key = `${Math.round(positions[i * 3]! * 1e5)},${Math.round(positions[i * 3 + 1]! * 1e5)},${Math.round(positions[i * 3 + 2]! * 1e5)}`;
    (buckets.get(key) ?? buckets.set(key, []).get(key)!).push(i);
  }
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (const group of buckets.values()) {
    if (group.length < 2) continue;
    for (const i of group) {
      a.fromBufferAttribute(normal, i);
      const sum = new THREE.Vector3();
      for (const j of group) {
        b.fromBufferAttribute(normal, j);
        if (a.dot(b) > 0.5) sum.add(b);
      }
      sum.normalize();
      normal.setXYZ(i, sum.x, sum.y, sum.z);
    }
  }
  return { positions, normals: Array.from(normal.array as Float32Array), uvs, indices };
}

/* ============================================================================================
 * Body
 * ==========================================================================================*/

// [y, half-width, half-depth] — size M, ghost mannequin.
const BODY_PROFILE: [number, number, number][] = [
  [0.055, 0.236, 0.108],
  [0.1, 0.26, 0.121],
  [0.16, 0.267, 0.125],
  [0.26, 0.263, 0.122],
  [0.38, 0.266, 0.124],
  [0.48, 0.27, 0.127],
  [0.55, 0.268, 0.125],
  [0.6, 0.258, 0.118],
  [0.64, 0.225, 0.106],
  [0.672, 0.165, 0.094],
  [0.697, 0.106, 0.086],
];
const Y_BOTTOM = BODY_PROFILE[0]![0];
const Y_NECK = BODY_PROFILE[BODY_PROFILE.length - 1]![0];
const halfW = spline(
  BODY_PROFILE.map((r) => r[0]),
  BODY_PROFILE.map((r) => r[1]),
);
const halfD = spline(
  BODY_PROFILE.map((r) => r[0]),
  BODY_PROFILE.map((r) => r[1 + 1]),
);
const BODY_EXP = 2.5;
const UV_SCALE = 1.48; // metres per UV unit on the body

/** Undisplaced cross-section point. φ = 0 at the wearer's right side, π/2 front, π left, 3π/2 back. */
function sectionXZ(phi: number, y: number): [number, number] {
  const c = Math.cos(phi),
    s = Math.sin(phi);
  const w = halfW(y),
    d = halfD(y) * (s < 0 ? 1.05 : 1);
  return [-w * se(c, BODY_EXP), d * se(s, BODY_EXP)];
}

/** Fold displacement (metres, along the outward section normal). */
function bodyFold(phi: number, y: number) {
  const cx = Math.cos(phi) * 3,
    cz = Math.sin(phi) * 3;
  // Fabric gathered by the waistband: irregular vertical folds fading upwards.
  const gather =
    (1 - smoothstep(0.065, 0.2, y)) * 0.0055 * Math.sin(phi * 23 + 4 * fbm(cx, cz, 1.3));
  // Soft drape everywhere, a little stronger at the sides under the arms.
  const side =
    Math.pow(Math.abs(Math.cos(phi)), 3) * smoothstep(0.2, 0.45, y) * (1 - smoothstep(0.5, 0.6, y));
  const drape = (fbm(cx * 0.8, y * 7, cz * 0.8) - 0.5) * (0.006 + 0.006 * side);
  // The hem tucks inside the waistband: no folds there, and pulled in slightly.
  const tuck = smoothstep(0.074, 0.1, y);
  const tuckIn = -0.006 * (1 - smoothstep(0.07, 0.085, y));
  // Fade out near the neckline so the collar join stays clean.
  return (gather + drape) * tuck * (1 - smoothstep(0.6, 0.66, y)) + tuckIn;
}

function bodyPoint(phi: number, y: number, offset = 0): THREE.Vector3 {
  const [x, z] = sectionXZ(phi, y);
  const [x1, z1] = sectionXZ(phi + 1e-4, y);
  const tx = x1 - x,
    tz = z1 - z;
  let nx = tz,
    nz = -tx;
  if (nx * x + nz * z < 0) {
    nx = -nx;
    nz = -nz;
  }
  const len = Math.hypot(nx, nz) || 1;
  const d = bodyFold(phi, y) + offset;
  return new THREE.Vector3(x + (nx / len) * d, y, z + (nz / len) * d);
}

/** Arc-length table of a cross-section, for even sampling and isotropic UVs. */
const arcCache = new Map<number, { phis: Float64Array; s: Float64Array }>();
function arcTable(y: number) {
  const key = Math.round(y * 1e5);
  let t = arcCache.get(key);
  if (!t) {
    const M = 1440;
    const phis = new Float64Array(M + 1),
      s = new Float64Array(M + 1);
    let prev = sectionXZ(0, y);
    for (let i = 0; i <= M; i++) {
      const phi = (i / M) * TAU;
      const p = sectionXZ(phi, y);
      phis[i] = phi;
      s[i] = i === 0 ? 0 : s[i - 1]! + Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      prev = p;
    }
    t = { phis, s };
    arcCache.set(key, t);
  }
  return t;
}
const arcAt = (y: number, phi: number) => {
  const { s } = arcTable(y);
  const f = ((((phi % TAU) + TAU) % TAU) / TAU) * (s.length - 1);
  const i = Math.floor(f);
  return lerp(s[i]!, s[Math.min(i + 1, s.length - 1)]!, f - i);
};
const phiAtArc = (y: number, target: number) => {
  const { phis, s } = arcTable(y);
  let lo = 0,
    hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid]! < target) lo = mid;
    else hi = mid;
  }
  const t = (target - s[lo]!) / (s[hi]! - s[lo]! || 1);
  return lerp(phis[lo]!, phis[hi]!, t);
};

/** Rows distributed by profile arc length so the shoulder slope gets enough resolution. */
function bodyRows(n: number) {
  const samples = 400;
  const ys: number[] = [],
    L: number[] = [0];
  for (let i = 0; i <= samples; i++) ys.push(lerp(Y_BOTTOM, Y_NECK, i / samples));
  for (let i = 1; i <= samples; i++)
    L.push(L[i - 1]! + Math.hypot(ys[i]! - ys[i - 1]!, halfW(ys[i]!) - halfW(ys[i - 1]!)));
  const total = L[samples]!;
  const out: number[] = [];
  for (let r = 0; r <= n; r++) {
    const target = (r / n) * total;
    let k = L.findIndex((x) => x >= target);
    if (k <= 0) k = 1;
    out.push(lerp(ys[k - 1]!, ys[k]!, (target - L[k - 1]!) / (L[k]! - L[k - 1]! || 1)));
  }
  return out;
}

const bodyV = (y: number) => 0.02 + (y - Y_BOTTOM) / UV_SCALE;
/** Front-panel u extent per row, used for side-seam stitching in the normal map. */
const bodyIslandEdges: { v: number; front: [number, number]; back: [number, number] }[] = [];

function buildBody() {
  const part = new Part((p) => new THREE.Vector3(0, p.y, 0));
  const rows = bodyRows(110);
  const COLS = 96;
  for (const panel of ["front", "back"] as const) {
    const [phiA, phiB, phiC] =
      panel === "front" ? [0, Math.PI, Math.PI / 2] : [Math.PI, TAU, 1.5 * Math.PI];
    const uCentre = panel === "front" ? 0.25 : 0.75;
    part.grid(rows.length - 1, COLS, (u, v) => {
      const y = rows[Math.round(v * (rows.length - 1))]!;
      const sA = arcAt(y, phiA),
        sB = phiB === TAU ? arcTable(y).s[arcTable(y).s.length - 1]! : arcAt(y, phiB);
      const s = lerp(sA, sB, u);
      const phi = phiAtArc(y, s);
      const p = bodyPoint(phi, y);
      return { p: [p.x, p.y, p.z], uv: [uCentre + (s - arcAt(y, phiC)) / UV_SCALE, bodyV(y)] };
    });
  }
  for (let i = 0; i <= 64; i++) {
    const y = lerp(Y_BOTTOM, Y_NECK, i / 64);
    const sF = arcAt(y, Math.PI / 2),
      sB = arcAt(y, 1.5 * Math.PI);
    const total = arcTable(y).s[arcTable(y).s.length - 1]!;
    bodyIslandEdges.push({
      v: bodyV(y),
      front: [0.25 - sF / UV_SCALE, 0.25 + (arcAt(y, Math.PI) - sF) / UV_SCALE],
      back: [0.75 - (sB - arcAt(y, Math.PI)) / UV_SCALE, 0.75 + (total - sB) / UV_SCALE],
    });
  }
  return part;
}

/** Surface point on the front of the body at a horizontal arc offset from the centre line. */
function bodyFrontAt(sOffset: number, y: number, offset = 0) {
  const phi = phiAtArc(y, arcAt(y, Math.PI / 2) + sOffset);
  return bodyPoint(phi, y, offset);
}
function bodyNormalAt(sOffset: number, y: number) {
  const p = bodyFrontAt(sOffset, y);
  const a = bodyFrontAt(sOffset + 0.002, y).sub(p);
  const b = bodyFrontAt(sOffset, y + 0.002).sub(p);
  const n = new THREE.Vector3().crossVectors(a, b).normalize();
  if (n.z < 0) n.negate();
  return n;
}

/* ============================================================================================
 * Kangaroo pocket
 * ==========================================================================================*/

const POCKET = {
  y0: 0.105,
  y1: 0.33,
  yKnee: 0.16,
  halfBottom: 0.178,
  halfTop: 0.125,
  standOff: 0.006,
};
const pocketHalf = (y: number) =>
  y < POCKET.yKnee
    ? POCKET.halfBottom
    : lerp(
        POCKET.halfBottom,
        POCKET.halfTop,
        smoothstep(POCKET.yKnee, POCKET.y1, y) * 0.35 +
          ((y - POCKET.yKnee) / (POCKET.y1 - POCKET.yKnee)) * 0.65,
      );

function buildPocket() {
  const part = new Part((p) => new THREE.Vector3(0, p.y, 0));
  const at = (a: number, b: number, extra: number) => {
    const y = lerp(POCKET.y0, POCKET.y1, b);
    const s = (a * 2 - 1) * pocketHalf(y);
    return bodyFrontAt(s, y).add(bodyNormalAt(s, y).multiplyScalar(extra));
  };
  // Face, slightly puffed in the middle.
  part.grid(28, 40, (a, b) => {
    const p = at(a, b, POCKET.standOff + 0.005 * Math.sin(Math.PI * a) * Math.sin(Math.PI * b));
    return { p: [p.x, p.y, p.z], uv: [0.04 + a * 0.92, 0.06 + b * 0.92] };
  });
  // Edge wall around the whole perimeter (gives the pocket visible thickness).
  const perimeter: [number, number][] = [];
  const N = 60;
  for (let i = 0; i < N; i++) perimeter.push([i / N, 0]);
  for (let i = 0; i < N; i++) perimeter.push([1, i / N]);
  for (let i = 0; i < N; i++) perimeter.push([1 - i / N, 1]);
  for (let i = 0; i <= N; i++) perimeter.push([0, 1 - i / N]);
  part.grid(1, perimeter.length - 1, (u, v) => {
    const [a, b] = perimeter[Math.round(u * (perimeter.length - 1))]!;
    const p = at(a, b, v * POCKET.standOff);
    return { p: [p.x, p.y, p.z], uv: [u, 0.01 + v * 0.03] };
  });
  return part;
}

/* ============================================================================================
 * Sleeves & cuffs
 * ==========================================================================================*/

function sleevePath(side: 1 | -1) {
  return new THREE.CatmullRomCurve3(
    (
      [
        [0.15, 0.565, 0.0],
        [0.27, 0.55, 0.0],
        [0.345, 0.42, 0.01],
        [0.39, 0.26, 0.03],
        [0.41, 0.125, 0.045],
      ] as P3[]
    ).map(([x, y, z]) => new THREE.Vector3(x * side, y, z)),
    false,
    "centripetal",
  );
}

/** Frame at curve parameter t (extends linearly past t = 1). */
function frameAt(curve: THREE.CatmullRomCurve3, t: number) {
  const tc = clamp(t, 0, 1);
  const c = curve.getPoint(tc);
  const T = curve.getTangent(tc).normalize();
  if (t > 1) c.addScaledVector(T, (t - 1) * curve.getLength());
  // Underarm direction: towards the body (−x on the left sleeve, +x on the right) and down.
  const n1 = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 0, 1)).normalize();
  if (n1.x * curve.getPoint(1).x > 0) n1.negate();
  const n2 = new THREE.Vector3().crossVectors(n1, T).normalize();
  return { c, T, n1, n2 };
}

const SLEEVE_R = spline([0, 0.18, 0.45, 0.8, 1], [0.086, 0.076, 0.066, 0.058, 0.05]);
const CUFF_LEN = 0.072;
const CUFF_R = 0.041;

function sleeveRadius(t: number, phi: number, side: number) {
  let r = SLEEVE_R(t);
  // Elbow crease on the inner side of the arm.
  const inner = Math.max(0, Math.cos(phi - Math.PI * 0.5 * side));
  r -= 0.007 * Math.exp(-(((t - 0.52) / 0.045) ** 2)) * inner;
  // Gathering above the cuff: diagonal ripples.
  const gatherAmt = smoothstep(0.7, 0.97, t);
  r +=
    gatherAmt *
    0.0055 *
    Math.sin(t * 115 + phi * 2 + 2.5 * fbm(Math.cos(phi) * 2, Math.sin(phi) * 2, t * 4));
  // General drape.
  r += (fbm(Math.cos(phi) * 1.5 + side * 7, Math.sin(phi) * 1.5, t * 5) - 0.5) * 0.007;
  // Slightly elliptical cross-section (flatter front-to-back).
  return r * (1 - 0.06 * Math.cos(2 * phi));
}

function buildSleeve(side: 1 | -1) {
  const curve = sleevePath(side);
  const part = new Part((p) => {
    let best = curve.getPoint(0),
      d = Infinity;
    for (let i = 0; i <= 80; i++) {
      const c = curve.getPoint(i / 80);
      const dd = c.distanceToSquared(p);
      if (dd < d) {
        d = dd;
        best = c;
      }
    }
    return best;
  });
  part.grid(80, 72, (u, v) => {
    const phi = u * TAU;
    const { c, n1, n2 } = frameAt(curve, v);
    const r = sleeveRadius(v, phi, side);
    const p = c.addScaledVector(n1, Math.cos(phi) * r).addScaledVector(n2, Math.sin(phi) * r);
    return { p: [p.x, p.y, p.z], uv: [u, v] };
  });
  return { part, curve };
}

/** Ribbed band with a turned lip at the open end. */
function ribbedTube(
  part: Part,
  ringAt: (v: number) => {
    centre: THREE.Vector3;
    a: THREE.Vector3;
    b: THREE.Vector3;
    ra: number;
    rb: number;
  },
  ribs: number,
  rows: number,
  uvV: [number, number],
) {
  const cols = ribs * 4;
  const rib = (phi: number) => 0.0011 * (0.5 + 0.5 * Math.cos(phi * ribs));
  const point = (phi: number, v: number, inset: number) => {
    const { centre, a, b, ra, rb } = ringAt(v);
    const k = 1 + (rib(phi) - inset) / ((ra + rb) / 2);
    return centre
      .clone()
      .addScaledVector(a, Math.cos(phi) * ra * k)
      .addScaledVector(b, Math.sin(phi) * rb * k);
  };
  part.grid(rows, cols, (u, v) => {
    const p = point(u * TAU, v, 0);
    return { p: [p.x, p.y, p.z], uv: [u, lerp(uvV[0], uvV[1], v)] };
  });
  // Lip: outer edge → inner edge (4 mm wall) at v = 1, then a short inner sleeve.
  part.grid(2, cols, (u, w) => {
    const p =
      w < 0.5
        ? point(u * TAU, 1, 0.004 * (w * 2))
        : point(u * TAU, 1 - 0.25 * (w - 0.5) * 2, 0.004);
    return { p: [p.x, p.y, p.z], uv: [u, lerp(uvV[1], uvV[1] + 0.02, w)] };
  });
}

/* ============================================================================================
 * Hood
 * ==========================================================================================*/

const HOOD = { e0: -0.98, e1: Math.PI / 2 - 0.03, cy: 0.84, ry: 0.168 };
const hoodA0 = (t: number) =>
  t <= 0.8
    ? 0.06 + 0.86 * Math.pow(Math.sin((Math.PI * t) / 0.8), 0.7)
    : 0.06 * (1 - (t - 0.8) / 0.2);

function hoodPoint(a: number, t: number, inset = 0): THREE.Vector3 {
  const e = lerp(HOOD.e0, HOOD.e1, t);
  const bottom = (1 - t) ** 2;
  const rx = 0.128 * (1 + 0.3 * bottom) * (1 - 0.12 * smoothstep(0.6, 1, t)) - inset;
  const rz = 0.15 * (1 + 0.27 * bottom) - inset;
  const ry = HOOD.ry - inset;
  const cz = -0.035 + 0.035 * bottom;
  const h = Math.cos(e);
  // Centre-back seam ridge and gentle sag folds on the sides.
  const ridge = 0.0028 * Math.exp(-(((a - Math.PI) / 0.07) ** 2)) * Math.sin(Math.PI * t);
  const sag =
    (fbm(Math.cos(a) * 2 + 3, Math.sin(a) * 2, t * 3.5) - 0.5) * 0.008 * Math.sin(Math.PI * t);
  const k = 1 + (ridge + sag) / 0.15;
  return new THREE.Vector3(
    rx * h * Math.sin(a) * k,
    HOOD.cy + ry * Math.sin(e),
    cz + rz * h * Math.cos(a) * k,
  );
}

function buildHood() {
  const centre = () => new THREE.Vector3(0, HOOD.cy - 0.02, -0.03);
  const outer = new Part((p) => centre().setY(Math.max(p.y, Y_NECK + 0.02)));
  const lining = new Part((p) => {
    // The visible side of the lining faces into the hood cavity.
    const c = centre();
    return c.add(p.clone().sub(c).multiplyScalar(2));
  });
  const ROWS = 56,
    COLS = 96;
  const shell = (part: Part, inset: number) =>
    part.grid(ROWS, COLS, (u, t) => {
      const a0 = hoodA0(t);
      const a = lerp(a0, TAU - a0, u);
      const p = hoodPoint(a, t, inset);
      return { p: [p.x, p.y, p.z], uv: [a / TAU, 0.06 + t * 0.9] };
    });
  shell(outer, 0);
  shell(lining, 0.004);

  // Collar: blends the neckline of the body into the bottom of the hood.
  outer.grid(8, COLS, (u, w) => {
    const a0 = hoodA0(0);
    const a = lerp(a0, TAU - a0, u);
    const neck = bodyPoint(a + Math.PI / 2, Y_NECK - 0.012, -0.002);
    const hood = hoodPoint(a, 0);
    const k = smoothstep(0, 1, w);
    const p = neck.lerp(hood, k);
    // Slight outward roll where the collar meets the shoulders.
    const out = new THREE.Vector3(p.x, 0, p.z - 0.01)
      .normalize()
      .multiplyScalar(0.004 * Math.sin(Math.PI * w));
    p.add(out);
    return { p: [p.x, p.y, p.z], uv: [a / TAU, 0.01 + w * 0.05] };
  });

  // Rolled drawstring channel around the face opening (covers the outer/lining gap).
  const edge: THREE.Vector3[] = [];
  const steps = 70;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 0.8;
    edge.push(hoodPoint(hoodA0(t), t, 0.002));
  }
  for (let i = steps; i >= 0; i--) {
    const t = (i / steps) * 0.8;
    edge.push(hoodPoint(TAU - hoodA0(t), t, 0.002));
  }
  const rim = new THREE.CatmullRomCurve3(edge, false, "centripetal");
  const rimPart = new Part((p) => {
    let best = edge[0]!,
      d = Infinity;
    for (const e of edge) {
      const dd = e.distanceToSquared(p);
      if (dd < d) {
        d = dd;
        best = e;
      }
    }
    return best;
  });
  rimPart.grid(160, 16, (u, v) => {
    const c = rim.getPointAt(v);
    const T = rim.getTangentAt(v);
    const n1 = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 0, 1)).normalize();
    if (n1.lengthSq() < 0.5) n1.set(1, 0, 0);
    const n2 = new THREE.Vector3().crossVectors(n1, T).normalize();
    const phi = u * TAU;
    const p = c
      .addScaledVector(n1, Math.cos(phi) * 0.0068)
      .addScaledVector(n2, Math.sin(phi) * 0.0068);
    return { p: [p.x, p.y, p.z], uv: [0.02 + u * 0.02, 0.06 + v * 0.9] };
  });

  return { outer, lining, rim: rimPart };
}

/* ============================================================================================
 * Drawstrings & hardware
 * ==========================================================================================*/

function buildDrawstrings() {
  const cords = new Part((p) => new THREE.Vector3(Math.sign(p.x) * 0.045, p.y, p.z - 0.003));
  const metal = new Part((p) => {
    const tipTop = p.y > 0.6 ? 0.7 : 0.45;
    return new THREE.Vector3(Math.sign(p.x) * 0.048, Math.min(p.y, tipTop), p.z - 0.004);
  });
  const ends: THREE.Vector3[] = [];
  for (const side of [1, -1] as const) {
    const eyelet = hoodPoint(side === 1 ? 0.3 : TAU - 0.3, 0.05, -0.004);
    const frontZ = (y: number) => bodyFrontAt(side * 0.045, y).z;
    const path = new THREE.CatmullRomCurve3(
      [
        eyelet,
        new THREE.Vector3(eyelet.x * 1.05, eyelet.y - 0.045, eyelet.z + 0.03),
        new THREE.Vector3(side * 0.047, 0.585, frontZ(0.585) + 0.011),
        new THREE.Vector3(side * 0.049, 0.5, frontZ(0.5) + 0.01),
        new THREE.Vector3(side * 0.05, 0.445, frontZ(0.445) + 0.01),
      ],
      false,
      "centripetal",
    );
    // Flat cord (8 mm × 3 mm) with a slight twist.
    cords.grid(60, 12, (u, v) => {
      const c = path.getPointAt(v);
      const T = path.getTangentAt(v);
      const n1 = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 0, 1)).normalize();
      const n2 = new THREE.Vector3().crossVectors(n1, T).normalize();
      const twist = v * 0.6 * side;
      const phi = u * TAU;
      const ca = Math.cos(phi),
        sa = Math.sin(phi);
      const x = 0.004 * ca,
        y = 0.0016 * sa;
      const p = c
        .addScaledVector(n1, x * Math.cos(twist) - y * Math.sin(twist))
        .addScaledVector(n2, x * Math.sin(twist) + y * Math.cos(twist));
      return { p: [p.x, p.y, p.z], uv: [u * 0.25, v] };
    });
    ends.push(path.getPointAt(1));
    // Aglet (metal tip) continuing the cord direction.
    const T = path.getTangentAt(1);
    const n1 = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 0, 1)).normalize();
    const n2 = new THREE.Vector3().crossVectors(n1, T).normalize();
    const start = path.getPointAt(0.985);
    metal.grid(4, 20, (u, v) => {
      const phi = u * TAU;
      const r = v < 0.25 ? 0.0034 : v > 0.85 ? 0.0034 * (1 - ((v - 0.85) / 0.15) * 0.6) : 0.0038;
      const c = start.clone().addScaledVector(T, v * 0.026);
      const p = c.addScaledVector(n1, Math.cos(phi) * r).addScaledVector(n2, Math.sin(phi) * r);
      return { p: [p.x, p.y, p.z], uv: [u, v] };
    });
    // Eyelet ring (torus) facing outwards from the hood.
    const normal = eyelet
      .clone()
      .sub(new THREE.Vector3(0, eyelet.y, -0.03))
      .normalize();
    const ea = new THREE.Vector3().crossVectors(normal, new THREE.Vector3(0, 1, 0)).normalize();
    const eb = new THREE.Vector3().crossVectors(ea, normal).normalize();
    metal.grid(10, 24, (u, v) => {
      const big = u * TAU,
        small = v * TAU;
      const ring = ea
        .clone()
        .multiplyScalar(Math.cos(big))
        .add(eb.clone().multiplyScalar(Math.sin(big)));
      const p = eyelet
        .clone()
        .addScaledVector(ring, 0.0062 + 0.0016 * Math.cos(small))
        .addScaledVector(normal, 0.0016 * Math.sin(small) + 0.001);
      return { p: [p.x, p.y, p.z], uv: [u, v] };
    });
  }
  return { cords, metal };
}

/* ============================================================================================
 * Normal maps
 * ==========================================================================================*/

type HeightFn = (u: number, v: number, px: number) => number;

/**
 * Renders a tangent-space normal map (OpenGL convention) from a height function sampled in UV
 * space. glTF UV (0,0) is the top-left texel, so row = v · size.
 */
async function normalMap(size: number, height: HeightFn, strength: number) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      H[y * size + x] = height((x + 0.5) / size, (y + 0.5) / size, 1 / size);
  const out = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = H[y * size + Math.max(0, x - 1)]!,
        r = H[y * size + Math.min(size - 1, x + 1)]!;
      const d = H[Math.max(0, y - 1) * size + x]!,
        u = H[Math.min(size - 1, y + 1) * size + x]!;
      let nx = (l - r) * strength,
        ny = (d - u) * strength,
        nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 3;
      out[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    }
  return sharp(out, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 86, smartSubsample: true })
    .toBuffer();
}

/** Fleece grain: fine noise plus a faint knit direction. */
const grain = (u: number, v: number, scale: number) =>
  0.55 * noise3(u * scale, v * scale, 0.5) +
  0.3 * noise3(u * scale * 2.7, v * scale * 2.7, 3.1) +
  0.15 * Math.sin(v * scale * 9) * 0.5;

/** Seam: a soft groove at distance 0 with dashed topstitching either side. */
function seam(dist: number, along: number, px: number) {
  const groove = -1.4 * Math.exp(-((dist / (2.2 * px)) ** 2));
  const dash = 0.5 + 0.5 * Math.cos(along * 2600);
  const stitchLine = (o: number) => Math.exp(-(((Math.abs(dist) - o * px) / (0.9 * px)) ** 2));
  return groove + 0.9 * clamp(dash * 1.6 - 0.3, 0, 1) * stitchLine(7);
}

const bodyHeight: HeightFn = (u, v, px) => {
  let h = grain(u, v, 380) * 0.35;
  // Side seams: nearest island edge for this row.
  const first = bodyIslandEdges[0]!,
    last = bodyIslandEdges[bodyIslandEdges.length - 1]!;
  const idx = Math.round(
    clamp((v - first.v) / (last.v - first.v), 0, 1) * (bodyIslandEdges.length - 1),
  );
  const row = bodyIslandEdges[idx]!;
  const island = u < 0.5 ? row.front : row.back;
  const dist = Math.min(Math.abs(u - island[0]), Math.abs(u - island[1]));
  // Side seams run from the hem to the armpit; the shoulder slope has none.
  const fade = 1 - smoothstep(bodyV(0.46), bodyV(0.5), v);
  if (dist < 20 * px && fade > 0) h += seam(dist, v, px) * fade;
  return h;
};
const sleeveHeight: HeightFn = (u, v, px) => {
  let h = grain(u, v, 260) * 0.35;
  const dist = Math.min(u, 1 - u);
  if (dist < 20 * px) h += seam(dist, v, px);
  // Armhole topstitching where the sleeve meets the body.
  const dArm = Math.abs(v - 0.14);
  if (dArm < 20 * px) h += seam(dArm, u, px) * 0.8;
  return h;
};
const hoodHeight: HeightFn = (u, v, px) => {
  let h = grain(u, v, 220) * 0.35;
  const dist = Math.abs(u - 0.5);
  if (dist < 20 * px && v > 0.06) h += seam(dist, v, px);
  return h;
};
const pocketHeight: HeightFn = (u, v, px) => {
  let h = grain(u, v, 160) * 0.35;
  const d = Math.min(u - 0.04, 0.96 - u, v - 0.06, 0.98 - v);
  if (d > 0 && d < 30 * px) {
    const along = Math.min(u - 0.04, 0.96 - u) === d ? v : u;
    h +=
      0.9 *
      clamp((0.5 + 0.5 * Math.cos(along * 1300)) * 1.6 - 0.3, 0, 1) *
      Math.exp(-(((d - 12 * px) / (1.2 * px)) ** 2));
  }
  return h;
};
const ribHeight: HeightFn = (u, v) => grain(u, v, 200) * 0.25 + 0.2 * Math.sin(v * 900);
const liningHeight: HeightFn = (u, v) => grain(u, v, 160) * 0.5;
const cordHeight: HeightFn = (u, v) =>
  0.6 * Math.sin((u * 4 + v) * 260) + 0.4 * noise3(u * 90, v * 90, 2);

/* ============================================================================================
 * Assemble
 * ==========================================================================================*/

async function main() {
  const body = buildBody();
  const pocket = buildPocket();
  const left = buildSleeve(1);
  const right = buildSleeve(-1);

  const cuffs = new Part((p) => {
    const curve = p.x > 0 ? left.curve : right.curve;
    return frameAt(curve, 1.05).c;
  });
  for (const s of [left, right]) {
    const cuffT = CUFF_LEN / s.curve.getLength();
    ribbedTube(
      cuffs,
      (v) => {
        const t = lerp(0.985, 1 + cuffT, v);
        const { c, n1, n2 } = frameAt(s.curve, t);
        const r = lerp(0.046, CUFF_R, smoothstep(0, 0.3, v));
        return { centre: c, a: n1, b: n2, ra: r, rb: r * 0.93 };
      },
      44,
      6,
      [0.05, 0.9],
    );
  }

  const waistband = new Part((p) => new THREE.Vector3(0, p.y, 0));
  ribbedTube(
    waistband,
    (v) => {
      // v = 0 at the top (tucked under the body), 1 at the bottom hem.
      const y = lerp(0.076, 0.0, v);
      const k = lerp(0.995, 0.975, v);
      return {
        centre: new THREE.Vector3(0, y, 0),
        a: new THREE.Vector3(-1, 0, 0),
        b: new THREE.Vector3(0, 0, 1),
        ra: halfW(Y_BOTTOM) * k,
        rb: halfD(Y_BOTTOM) * k * 1.02,
      };
    },
    170,
    4,
    [0.05, 0.9],
  );

  const hood = buildHood();
  const strings = buildDrawstrings();

  const sections: {
    name: string;
    parts: Part[];
    color: [number, number, number];
    metallic?: boolean;
    normal?: { size: number; fn: HeightFn; strength: number };
  }[] = [
    {
      name: "Body",
      parts: [body],
      color: [0.09, 0.11, 0.19],
      normal: { size: 2048, fn: bodyHeight, strength: 2.2 },
    },
    {
      name: "Pocket",
      parts: [pocket],
      color: [0.09, 0.11, 0.19],
      normal: { size: 512, fn: pocketHeight, strength: 2.2 },
    },
    {
      name: "LeftSleeve",
      parts: [left.part],
      color: [0.09, 0.11, 0.19],
      normal: { size: 1024, fn: sleeveHeight, strength: 2.2 },
    },
    {
      name: "RightSleeve",
      parts: [right.part],
      color: [0.09, 0.11, 0.19],
      normal: { size: 1024, fn: sleeveHeight, strength: 2.2 },
    },
    {
      name: "Cuffs",
      parts: [cuffs],
      color: [0.08, 0.1, 0.17],
      normal: { size: 512, fn: ribHeight, strength: 2 },
    },
    {
      name: "Waistband",
      parts: [waistband],
      color: [0.08, 0.1, 0.17],
      normal: { size: 512, fn: ribHeight, strength: 2 },
    },
    {
      name: "Hood",
      parts: [hood.outer, hood.rim],
      color: [0.09, 0.11, 0.19],
      normal: { size: 1024, fn: hoodHeight, strength: 2.2 },
    },
    {
      name: "HoodLining",
      parts: [hood.lining],
      color: [0.55, 0.56, 0.58],
      normal: { size: 512, fn: liningHeight, strength: 1.6 },
    },
    {
      name: "Drawstrings",
      parts: [strings.cords],
      color: [0.92, 0.92, 0.9],
      normal: { size: 256, fn: cordHeight, strength: 2.5 },
    },
    { name: "Aglets", parts: [strings.metal], color: [0.78, 0.78, 0.8], metallic: true },
  ];

  const doc = new Document();
  doc.getRoot().getAsset().generator = "ums generate-hoodie v2";
  const buffer = doc.createBuffer();
  const scene = doc.createScene("Hoodie");
  doc.getRoot().setDefaultScene(scene);
  const root = doc.createNode("Hoodie");
  scene.addChild(root);
  const textureCache = new Map<HeightFn, Texture>();

  for (const s of sections) {
    const g = buildGeometry(s.parts);
    const material = doc
      .createMaterial(`${s.metallic ? "Metal" : "Fabric"}_${s.name}`)
      .setBaseColorFactor([...s.color, 1])
      .setRoughnessFactor(s.metallic ? 0.32 : 0.9)
      .setMetallicFactor(s.metallic ? 1 : 0)
      .setDoubleSided(true);
    if (s.normal) {
      let tex = textureCache.get(s.normal.fn);
      if (!tex) {
        const img = await normalMap(s.normal.size, s.normal.fn, s.normal.strength);
        tex = doc
          .createTexture(`${s.name}_normal`)
          .setImage(new Uint8Array(img))
          .setMimeType("image/webp")
          .setURI(`${s.name}_normal.webp`);
        textureCache.set(s.normal.fn, tex);
      }
      material.setNormalTexture(tex).setNormalScale(0.9);
    }
    const vertexCount = g.positions.length / 3;
    const prim = doc
      .createPrimitive()
      .setAttribute(
        "POSITION",
        doc
          .createAccessor()
          .setType("VEC3")
          .setArray(new Float32Array(g.positions))
          .setBuffer(buffer),
      )
      .setAttribute(
        "NORMAL",
        doc
          .createAccessor()
          .setType("VEC3")
          .setArray(new Float32Array(g.normals))
          .setBuffer(buffer),
      )
      .setAttribute(
        "TEXCOORD_0",
        doc.createAccessor().setType("VEC2").setArray(new Float32Array(g.uvs)).setBuffer(buffer),
      )
      .setIndices(
        doc
          .createAccessor()
          .setType("SCALAR")
          .setArray(vertexCount < 65535 ? new Uint16Array(g.indices) : new Uint32Array(g.indices))
          .setBuffer(buffer),
      )
      .setMaterial(material);
    root.addChild(doc.createNode(s.name).setMesh(doc.createMesh(s.name).addPrimitive(prim)));
  }

  // Compression that keeps float32 attributes in metres: vertex-cache reordering + Meshopt
  // attribute/index encoding. Deliberately no quantization — it would move vertices into a scaled
  // local space, and saved designs store positions in mesh-local metres.
  doc.createExtension(EXTTextureWebP).setRequired(true);
  await MeshoptEncoder.ready;
  await doc.transform(reorder({ encoder: MeshoptEncoder, target: "size" }));
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

  mkdirSync(path.dirname(OUT), { recursive: true });
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, EXTTextureWebP])
    .registerDependencies({
      "meshopt.encoder": MeshoptEncoder,
    });
  const glb = await io.writeBinary(doc);
  const report = await validateGlb(glb);
  console.log(
    JSON.stringify(
      {
        ok: report.ok,
        errors: report.errors,
        warnings: report.warnings,
        triangles: report.totalTriangles,
        meshes: report.meshes.map((m) => `${m.name} (${m.triangles})`),
        bbox: report.boundingBox,
      },
      null,
      2,
    ),
  );
  if (!report.ok) process.exit(1);
  await io.write(OUT, doc);
  console.log(`Wrote ${OUT} (${(glb.byteLength / 1024).toFixed(0)} KB)`);
}

void main();
