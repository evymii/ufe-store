import {
  placementSpots,
  type ConfiguredAnchor,
  type ConfiguredRegion,
  type DesignDocument,
  type ElementType,
  type ProductConfiguration,
} from "@ums/shared";
import { t } from "@/i18n";
import { spotHit } from "../lib/spot-hit";
import { viewFacing } from "../lib/surface";
import { useEditorStore } from "./editor-store";

export interface SpotOption {
  region: ConfiguredRegion;
  spot: ConfiguredAnchor;
  /** No room left in the region for another element (ignoring `movingId`). */
  full: boolean;
}

/** The one-tap spots for an element type, in region order, with capacity applied. */
export function spotOptions(
  config: ProductConfiguration,
  doc: DesignDocument,
  type: ElementType,
  movingId?: string | null,
): SpotOption[] {
  return config.regions
    .filter((r) => r.allowedTypes.includes(type))
    .flatMap((region) => {
      const used = doc.elements.filter((e) => e.regionId === region.id && e.id !== movingId).length;
      return placementSpots(region).map((spot) => ({
        region,
        spot,
        full: used >= region.maxElements,
      }));
    });
}

/**
 * Places the pending element at a spot, or moves the selected one there, then turns the camera
 * to face it. Returns whether anything changed.
 */
export function applySpot({ region, spot }: Pick<SpotOption, "region" | "spot">): boolean {
  const state = useEditorStore.getState();
  if (!state.config) return false;
  const hit = spotHit(region.meshName, spot.uv);
  if (!hit) {
    state.notify(t.editor.notices.spotUnavailable, "error");
    return false;
  }
  const opts = { widthCm: spot.widthCm };
  const ok =
    state.interaction.mode === "placing"
      ? state.placeAt(hit, opts)
      : state.selectedId
        ? state.moveElement(state.selectedId, hit, opts)
        : false;
  if (ok) state.requestView(viewFacing(hit.worldNormal, state.config.model.cameraPresets));
  return ok;
}
