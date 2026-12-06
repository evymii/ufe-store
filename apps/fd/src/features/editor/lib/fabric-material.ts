import * as THREE from "three";

/**
 * Fabric material for a garment mesh that keeps the model's own surface detail.
 *
 * Maps from the source glTF material (base colour, normal, roughness, AO, alpha) are reused, and
 * the zone colour is applied through `material.color`, which three.js multiplies with the base
 * colour map. Models prepared with `prepare-model` have greyscale base-colour textures, so the
 * result is the chosen colour with the original folds/knit preserved. Textures are shared with
 * the loaded glTF (owned by the loader cache) and must not be disposed here.
 */
export function createFabricMaterial(
  source?: THREE.Material | THREE.Material[] | null,
): THREE.MeshPhysicalMaterial {
  const src = (Array.isArray(source) ? source[0] : source) as
    THREE.MeshStandardMaterial | undefined;
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0.88,
    metalness: 0,
    sheen: 0.6,
    sheenRoughness: 0.75,
    side: THREE.DoubleSide,
  });
  if (src && (src as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    m.map = src.map;
    m.normalMap = src.normalMap;
    if (src.normalMap) m.normalScale.copy(src.normalScale);
    m.roughnessMap = src.roughnessMap;
    m.roughness = src.roughnessMap ? 1 : Math.max(0.6, src.roughness);
    m.aoMap = src.aoMap;
    m.aoMapIntensity = src.aoMapIntensity;
    m.alphaMap = src.alphaMap;
    m.transparent = src.transparent;
    m.alphaTest = src.alphaTest;
    m.userData.sourceColor = src.color.clone();
    // Hardware (eyelets, aglets, zips) keeps its metallic finish.
    if (src.metalness > 0.5) {
      m.metalness = src.metalness;
      m.roughness = src.roughness;
      m.sheen = 0;
      m.metalnessMap = src.metalnessMap;
    }
  }
  // Baked vertex colours would tint every zone identically.
  m.vertexColors = false;
  return m;
}

const WHITE = new THREE.Color("#ffffff");

/** The colour a fabric material shows for a zone colour (or its source colour without a zone). */
export function fabricColorFor(m: THREE.MeshPhysicalMaterial, hex: string | null): THREE.Color {
  return hex
    ? new THREE.Color(hex)
    : ((m.userData.sourceColor as THREE.Color | undefined)?.clone() ?? new THREE.Color("#888888"));
}

/** Applies a zone colour (or restores the source colour when the mesh has no zone). */
export function applyFabricColor(m: THREE.MeshPhysicalMaterial, hex: string | null) {
  const base = fabricColorFor(m, hex);
  m.color.copy(base);
  m.sheenColor.copy(base).lerp(WHITE, 0.25);
  m.needsUpdate = true;
}

/**
 * Moves the material a fraction `t` (0…1) of the way towards `target`, for colour changes that
 * blend over a few frames instead of jumping. Returns false once it has arrived.
 */
export function easeFabricColor(
  m: THREE.MeshPhysicalMaterial,
  target: THREE.Color,
  t: number,
): boolean {
  if (m.color.equals(target)) return false;
  m.color.lerp(target, t);
  if (
    Math.abs(m.color.r - target.r) +
      Math.abs(m.color.g - target.g) +
      Math.abs(m.color.b - target.b) <
    1e-3
  )
    m.color.copy(target);
  m.sheenColor.copy(m.color).lerp(WHITE, 0.25);
  return true;
}
