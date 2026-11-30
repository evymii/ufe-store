import * as THREE from "three";
import type { Vec2, Vec3 } from "@ums/shared";
import type { SurfaceHit } from "../state/editor-store";

/**
 * Placement mathematics. Pure functions over plain arrays so they are unit-testable and the
 * results can be stored in the design document directly.
 */

const _o = new THREE.Object3D();
const _target = new THREE.Vector3();

/**
 * Orientation of a decal projector at `position` facing along `normal`, rotated `rotationDeg`
 * around the normal. Uses the plain lookAt frame (x → viewer's right, y → up, z → out of the
 * surface), which makes DecalGeometry's UVs render artwork upright and unmirrored when viewed
 * from outside. Drei's default (extra 180° about Z and Y) mirrors artwork horizontally.
 * Verified visually with the Playwright smoke-test screenshots (front logo + back text).
 */
export function decalEuler(
  position: Vec3,
  normal: Vec3,
  rotationDeg: number,
): [number, number, number] {
  _o.position.set(...position);
  _o.rotation.set(0, 0, 0);
  _o.up.set(0, 1, 0);
  // Near-vertical normals make lookAt degenerate; fall back to a Z up-vector.
  if (Math.abs(normal[1]) > 0.98) _o.up.set(0, 0, 1);
  _o.lookAt(_target.set(position[0] + normal[0], position[1] + normal[1], position[2] + normal[2]));
  _o.rotateZ(THREE.MathUtils.degToRad(rotationDeg));
  return [_o.rotation.x, _o.rotation.y, _o.rotation.z];
}

/** Projector depth: deep enough to wrap gentle curvature, shallow enough not to reach the far side. */
export const DECAL_DEPTH = 0.05;

export function decalScale(widthM: number, heightM: number): [number, number, number] {
  return [widthM, heightM, DECAL_DEPTH];
}

const round = (n: number, p = 5) => Math.round(n * 10 ** p) / 10 ** p;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _na = new THREE.Vector3();
const _nb = new THREE.Vector3();
const _nc = new THREE.Vector3();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _faceWorld = new THREE.Vector3();
const _normalMatrix = new THREE.Matrix3();

const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _thicknessRay = new THREE.Raycaster();

/**
 * Distance (metres) from a surface point straight through the part to its opposite side,
 * i.e. the local diameter of a sleeve/cuff. Undefined when the ray exits without hitting
 * the same mesh again (open shells such as a pocket face).
 */
export function measureThickness(
  mesh: THREE.Mesh,
  worldPoint: THREE.Vector3,
  worldNormal: THREE.Vector3,
) {
  _rayDir.copy(worldNormal).negate().normalize();
  _rayOrigin.copy(worldPoint).addScaledVector(_rayDir, 0.002);
  _thicknessRay.set(_rayOrigin, _rayDir);
  _thicknessRay.far = 1;
  const hits = _thicknessRay.intersectObject(mesh, false);
  // Ignore near-coincident hits (e.g. a rib or seam right under the point).
  const far = hits.find((h) => h.distance > 0.01);
  return far ? far.distance + 0.002 : undefined;
}

const _probeOrigin = new THREE.Vector3();
const _probeDir = new THREE.Vector3();
const _tangentUp = new THREE.Vector3();

/**
 * Vertical room (metres) for a logo centred on a surface point: walks up and down along the
 * surface (world-up projected onto the tangent plane) until the probe ray no longer finds the
 * same mesh near the expected depth, and returns twice the nearer distance — e.g. ≈ 7.5 cm at
 * the middle of a waistband, less near a panel edge. Capped at 0.4 m.
 */
export function measureVerticalRoom(
  mesh: THREE.Mesh,
  worldPoint: THREE.Vector3,
  worldNormal: THREE.Vector3,
) {
  _tangentUp.set(0, 1, 0).addScaledVector(worldNormal, -worldNormal.y);
  if (_tangentUp.lengthSq() < 1e-4) return undefined; // facing straight up/down
  _tangentUp.normalize();
  const STEP = 0.005,
    MAX = 0.2;
  const walk = (sign: 1 | -1) => {
    for (let d = STEP; d <= MAX; d += STEP) {
      _probeOrigin
        .copy(worldPoint)
        .addScaledVector(_tangentUp, sign * d)
        .addScaledVector(worldNormal, 0.03);
      _probeDir.copy(worldNormal).negate();
      _thicknessRay.set(_probeOrigin, _probeDir);
      _thicknessRay.far = 0.06;
      if (_thicknessRay.intersectObject(mesh, false).length === 0) return d - STEP;
    }
    return MAX;
  };
  // The logo is centred on the click, so the usable height is twice the nearer edge distance.
  return 2 * Math.min(walk(1), walk(-1));
}

/**
 * Converts a raycast intersection into a mesh-local SurfaceHit.
 * Returns null for back faces (e.g. looking at the inside of the hood through its opening).
 */
export function intersectionToHit(
  intersection: THREE.Intersection,
  rayDirection: THREE.Vector3,
  opts: { measureThickness?: boolean } = {},
): SurfaceHit | null {
  const mesh = intersection.object as THREE.Mesh;
  const face = intersection.face;
  const uv = intersection.uv;
  if (!(mesh instanceof THREE.Mesh) || !face || !uv) return null;

  // Back-face rejection uses the geometric face normal in world space.
  _normalMatrix.getNormalMatrix(mesh.matrixWorld);
  _faceWorld.copy(face.normal).applyMatrix3(_normalMatrix).normalize();
  if (_faceWorld.dot(rayDirection) > 0) return null;

  const geom = mesh.geometry as THREE.BufferGeometry;
  const pos = geom.getAttribute("position") as THREE.BufferAttribute;
  const nor = geom.getAttribute("normal") as THREE.BufferAttribute | undefined;

  _p.copy(intersection.point);
  mesh.worldToLocal(_p);

  if (nor) {
    // Smooth (interpolated) vertex normal for stable orientation while dragging.
    _a.fromBufferAttribute(pos, face.a);
    _b.fromBufferAttribute(pos, face.b);
    _c.fromBufferAttribute(pos, face.c);
    _na.fromBufferAttribute(nor, face.a);
    _nb.fromBufferAttribute(nor, face.b);
    _nc.fromBufferAttribute(nor, face.c);
    THREE.Triangle.getInterpolation(_p, _a, _b, _c, _na, _nb, _nc, _n);
    _n.normalize();
    // Double-sided garments: make the normal face the viewer side of the geometric face.
    if (_n.dot(face.normal) < 0) _n.negate();
  } else {
    _n.copy(face.normal);
  }

  // Only measured when placing (a few extra raycasts), not on every pointer move.
  const worldNormal = opts.measureThickness
    ? _n.clone().applyMatrix3(_normalMatrix).normalize()
    : null;
  const thickness = worldNormal
    ? measureThickness(mesh, intersection.point, worldNormal)
    : undefined;
  const verticalRoom = worldNormal
    ? measureVerticalRoom(mesh, intersection.point, worldNormal)
    : undefined;

  return {
    meshName: mesh.name,
    thickness,
    verticalRoom,
    position: [round(_p.x), round(_p.y), round(_p.z)],
    normal: [round(_n.x), round(_n.y), round(_n.z)],
    uv: [round(uv.x), round(uv.y)] as Vec2,
  };
}
