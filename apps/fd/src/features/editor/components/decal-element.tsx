"use client";

import { memo, useMemo } from "react";
import * as THREE from "three";
import { Decal } from "@react-three/drei";
import type { DesignElement, ProductConfiguration, Vec3 } from "@ums/shared";
import { decalEuler, decalScale } from "../lib/placement";
import { useElementTexture } from "./use-element-texture";

interface Props {
  element: DesignElement;
  config: ProductConfiguration;
  /** Overrides used for transient previews (dragging) without touching the document. */
  position?: Vec3;
  normal?: Vec3;
  renderOrder: number;
  /**
   * Mesh-local units per metre. Models whose meshes carry a scaled transform (e.g. authored in
   * other units) need sizes converted, because DecalGeometry works in the mesh's local space.
   */
  unitsPerMetre?: number;
  selected: boolean;
  ghost?: "valid" | "invalid";
}

const noRaycast = () => null;
const SELECTION_COLOR = new THREE.Color("#4F8CFF");

/** Thin rectangular frame used to show the selected element's bounds. */
let frameTexture: THREE.CanvasTexture | null = null;
function getFrameTexture() {
  if (frameTexture) return frameTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.setLineDash([18, 12]);
  ctx.strokeRect(4, 4, 248, 248);
  frameTexture = new THREE.CanvasTexture(c);
  return frameTexture;
}

/** Element dimensions in metres. */
export function elementSize(
  element: DesignElement,
  aspect: number,
  heightEm = 1,
): [number, number] {
  if (element.type === "logo") {
    const w = element.widthCm / 100;
    return [w, w / aspect];
  }
  const h = (heightEm * element.sizeCm) / 100;
  return [h * aspect, h];
}

/**
 * One logo/text layer projected onto its parent garment mesh with DecalGeometry.
 * Must be rendered as a child of the target <mesh>.
 */
export const DecalElement = memo(function DecalElement({
  element,
  config,
  position,
  normal,
  renderOrder,
  selected,
  ghost,
  unitsPerMetre = 1,
}: Props) {
  const { texture } = useElementTexture(element, config);
  const pos = position ?? element.position;
  const nor = normal ?? element.normal;

  const rotation = useMemo(
    () => decalEuler(pos, nor, element.rotation),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pos[0], pos[1], pos[2], nor[0], nor[1], nor[2], element.rotation],
  );

  const colorHex = useMemo(() => {
    const id = element.type === "logo" ? element.tintColorId : element.colorId;
    return config.colors.find((c) => c.id === id)?.hex ?? "#FFFFFF";
  }, [element, config.colors]);

  if (!texture) return null;
  const [wm, hm] = elementSize(element, texture.aspect, texture.heightEm);
  const [w, h] = [wm * unitsPerMetre, hm * unitsPerMetre];
  const scale = decalScale(w, h).map((v, i) => (i === 2 ? v * unitsPerMetre : v)) as [
    number,
    number,
    number,
  ];
  const ghostColor = ghost === "invalid" ? "#FF4D4F" : undefined;

  return (
    <>
      <Decal
        position={pos}
        rotation={rotation}
        scale={scale}
        renderOrder={renderOrder}
        // Drei forces these onto the material; depth testing keeps back decals hidden from the front.
        depthTest
        polygonOffsetFactor={-4 - renderOrder}
        map={texture.texture}
        userData={{ elementId: ghost ? undefined : element.id }}
        // Exported GLBs keep this as the part name (e.g. "logo-el_…").
        name={ghost ? undefined : `${element.type}-${element.id}`}
        {...(ghost ? { raycast: noRaycast } : {})}
      >
        <meshStandardMaterial
          map={texture.texture}
          color={ghostColor ?? colorHex}
          transparent
          opacity={ghost ? 0.55 : element.opacity}
          roughness={0.75}
          metalness={0}
          polygonOffset
          polygonOffsetFactor={-4 - renderOrder}
          depthTest
          depthWrite={false}
          toneMapped={false}
        />
      </Decal>
      {selected && !ghost && (
        <Decal
          position={pos}
          rotation={rotation}
          scale={[w * 1.08 + 0.01 * unitsPerMetre, h * 1.08 + 0.01 * unitsPerMetre, scale[2]]}
          renderOrder={999}
          depthTest
          polygonOffsetFactor={-60}
          map={getFrameTexture()}
          raycast={noRaycast}
        >
          <meshBasicMaterial
            map={getFrameTexture()}
            color={SELECTION_COLOR}
            transparent
            polygonOffset
            polygonOffsetFactor={-60}
            depthTest
            depthWrite={false}
            toneMapped={false}
          />
        </Decal>
      )}
    </>
  );
});
