import { create } from "zustand";
import {
  createEmptyDesign,
  isUvInRegion,
  type CameraView,
  type ConfiguredRegion,
  type DesignDocument,
  type DesignElement,
  type DesignSharing,
  type ElementType,
  type LogoElement,
  type ProductConfiguration,
  type TextElement,
  type Vec2,
  type Vec3,
} from "@ums/shared";
import { t } from "@/i18n";

/**
 * Editor state. Everything here is plain serialisable data — never Three.js objects.
 * High-frequency pointer data during drags lives in `useDragStore`, not here, so the history
 * only receives one entry per completed gesture.
 */

export interface SurfaceHit {
  meshName: string;
  position: Vec3;
  normal: Vec3;
  uv: Vec2;
  /**
   * Garment thickness through the surface at this point (metres), e.g. the diameter of a
   * sleeve or cuff. Used to size new logos so they don't wrap around narrow parts.
   */
  thickness?: number;
  /** Vertical room on the part around the point (metres), e.g. the height of a waistband. */
  verticalRoom?: number;
}

/** Largest default logo width (cm) that sits flat on a part of the given thickness (m). */
export function fitLogoWidthCm(
  thickness: number | undefined,
  limits: { min: number; max: number; default: number },
  room?: { verticalRoom?: number; aspectRatio?: number },
) {
  let fit = limits.default;
  // ~85% of the part's local width (sleeve/cuff diameter).
  if (thickness && Number.isFinite(thickness)) fit = Math.min(fit, thickness * 100 * 0.85);
  // Logo height (= width / aspect) must fit ~85% of the vertical room (e.g. a waistband).
  if (room?.verticalRoom && room.verticalRoom > 0)
    fit = Math.min(fit, room.verticalRoom * 100 * 0.85 * (room.aspectRatio ?? 1));
  fit = Math.round(fit * 2) / 2; // 0.5 cm steps
  return Math.min(limits.max, Math.max(limits.min, fit));
}

export type PendingElement = { type: "logo"; logoId: string } | { type: "text" };

/** Extra placement data from a one-tap spot. */
export interface PlaceOptions {
  /** Suggested logo width (cm); clamped to the product's logo limits. */
  widthCm?: number | null;
}

const clampLogoWidth = (cm: number, limits: { min: number; max: number }) =>
  Math.min(limits.max, Math.max(limits.min, Math.round(cm * 2) / 2));

/** Interaction state machine: idle ⇄ placing, idle ⇄ dragging. */
export type Interaction =
  | { mode: "idle" }
  | { mode: "placing"; pending: PendingElement }
  | { mode: "dragging"; elementId: string };

export type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved"; at: string }
  | { status: "error"; message: string };

export interface EditorNotice {
  id: number;
  tone: "info" | "error";
  message: string;
}

const HISTORY_LIMIT = 100;
const COALESCE_MS = 700;

interface EditorState {
  config: ProductConfiguration | null;
  doc: DesignDocument | null;
  past: DesignDocument[];
  future: DesignDocument[];
  lastCoalesce: { key: string; at: number } | null;
  selectedId: string | null;
  interaction: Interaction;
  cameraRequest: { view: CameraView; nonce: number } | null;
  design: DesignMeta;
  dirty: boolean;
  save: SaveState;
  notice: EditorNotice | null;

  init(
    config: ProductConfiguration,
    doc?: DesignDocument,
    design?: { id: string | null; name: string },
  ): void;
  reset(): void;

  setZoneColor(zoneKey: string, colorId: string): void;
  beginPlacing(pending: PendingElement): void;
  cancelInteraction(): void;
  placeAt(hit: SurfaceHit, opts?: PlaceOptions): boolean;
  /** Moves an element to a surface point (drag end, spot buttons). False if not allowed there. */
  moveElement(id: string, hit: SurfaceHit, opts?: PlaceOptions): boolean;
  startDrag(elementId: string): void;
  endDrag(hit: SurfaceHit | null): void;
  updateElement(
    id: string,
    patch: Partial<LogoElement> | Partial<TextElement>,
    coalesceKey?: string,
  ): void;
  removeElement(id: string): void;
  duplicateElement(id: string): void;
  moveLayer(id: string, direction: "up" | "down" | "top" | "bottom"): void;
  /** Sets the stack from a list of element ids, top first (layers panel drag); one undo step. */
  setLayerOrder(idsTopFirst: string[]): void;
  select(id: string | null): void;

  undo(): void;
  redo(): void;

  requestView(view: CameraView): void;
  setDesign(design: DesignMeta): void;
  setSave(save: SaveState): void;
  markClean(): void;
  notify(message: string, tone?: EditorNotice["tone"]): void;
}

/** The saved design being edited: id once saved, and who can see it. */
export interface DesignMeta {
  id: string | null;
  name: string;
  sharing?: DesignSharing;
  /** An approved version is in the public gallery. */
  inGallery?: boolean;
}

let noticeId = 0;
let elementCounter = 0;
export const newElementId = () =>
  `el_${Date.now().toString(36)}_${(elementCounter++).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

/** Regions on `meshName` whose UV bounds contain `uv` and which accept `type`. */
export function regionsAt(
  config: ProductConfiguration,
  hit: Pick<SurfaceHit, "meshName" | "uv">,
  type: ElementType,
) {
  return config.regions.filter(
    (r) => r.meshName === hit.meshName && r.allowedTypes.includes(type) && isUvInRegion(hit.uv, r),
  );
}

/** Picks a region for an element at `hit`, honouring per-region capacity. */
export function resolveRegion(
  config: ProductConfiguration,
  doc: DesignDocument,
  hit: Pick<SurfaceHit, "meshName" | "uv">,
  type: ElementType,
  ignoreElementId?: string,
): { region: ConfiguredRegion | null; reason: string | null } {
  const candidates = regionsAt(config, hit, type);
  if (!candidates.length) {
    const labels = config.regions.filter((r) => r.allowedTypes.includes(type)).map((r) => r.label);
    return { region: null, reason: t.editor.notices.allowedAreas(type, labels.join(", ")) };
  }
  for (const r of candidates) {
    const used = doc.elements.filter((e) => e.regionId === r.id && e.id !== ignoreElementId).length;
    if (used < r.maxElements) return { region: r, reason: null };
  }
  return {
    region: null,
    reason: t.editor.notices.regionFull(candidates[0]!.label, candidates[0]!.maxElements),
  };
}

/**
 * Of `candidateIds`, the colour with the highest luminance contrast against the garment colour
 * of the zone that `meshName` belongs to — so new text and tinted logos are readable at once.
 */
export function contrastingColorId(
  config: ProductConfiguration,
  doc: DesignDocument,
  meshName: string,
  candidateIds: readonly string[] = config.colors.map((c) => c.id),
): string | undefined {
  const candidates = config.colors.filter((c) => candidateIds.includes(c.id));
  const zone = config.zones.find((z) => z.meshNames.includes(meshName));
  const garmentColorId = zone ? doc.zoneColors[zone.key] : undefined;
  const garment = config.colors.find((c) => c.id === garmentColorId);
  if (!garment) return candidates[0]?.id;
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  };
  return [...candidates].sort(
    (a, b) => Math.abs(lum(b.hex) - lum(garment.hex)) - Math.abs(lum(a.hex) - lum(garment.hex)),
  )[0]?.id;
}

const initial = {
  config: null,
  doc: null,
  past: [],
  future: [],
  lastCoalesce: null,
  selectedId: null,
  interaction: { mode: "idle" } as Interaction,
  cameraRequest: null,
  design: { id: null, name: "" },
  dirty: false,
  save: { status: "idle" } as SaveState,
  notice: null,
};

export const useEditorStore = create<EditorState>()((set, get) => {
  /** Applies an immutable change to the document and records history. */
  function commit(mutate: (doc: DesignDocument) => DesignDocument, coalesceKey?: string) {
    const { doc, past, lastCoalesce } = get();
    if (!doc) return;
    const next = { ...mutate(doc), updatedAt: new Date().toISOString() };
    const now = Date.now();
    const coalesce =
      !!coalesceKey && lastCoalesce?.key === coalesceKey && now - lastCoalesce.at < COALESCE_MS;
    set({
      doc: next,
      past: coalesce ? past : [...past, doc].slice(-HISTORY_LIMIT),
      future: [],
      lastCoalesce: coalesceKey ? { key: coalesceKey, at: now } : null,
      dirty: true,
    });
  }

  const mapElements = (doc: DesignDocument, fn: (els: DesignElement[]) => DesignElement[]) => ({
    ...doc,
    elements: fn(doc.elements),
  });

  return {
    ...initial,

    init(config, doc, design) {
      set({
        ...initial,
        config,
        doc: doc ?? createEmptyDesign(config),
        design: design ?? { id: null, name: t.editor.top.defaultName(config.productName) },
      });
    },
    reset: () => set(initial),

    setZoneColor(zoneKey, colorId) {
      const { config, doc } = get();
      const zone = config?.zones.find((z) => z.key === zoneKey);
      if (!zone || !zone.colorIds.includes(colorId) || doc?.zoneColors[zoneKey] === colorId) return;
      commit((d) => ({ ...d, zoneColors: { ...d.zoneColors, [zoneKey]: colorId } }));
    },

    beginPlacing(pending) {
      const { config, doc } = get();
      if (!config || !doc) return;
      if (doc.elements.length >= config.limits.maxElements) {
        get().notify(t.editor.notices.maxElements(config.limits.maxElements), "error");
        return;
      }
      set({ interaction: { mode: "placing", pending }, selectedId: null });
    },

    cancelInteraction: () => set({ interaction: { mode: "idle" } }),

    placeAt(hit, opts) {
      const { config, doc, interaction } = get();
      if (!config || !doc || interaction.mode !== "placing") return false;
      const { pending } = interaction;
      const { region, reason } = resolveRegion(config, doc, hit, pending.type);
      if (!region) {
        get().notify(reason ?? t.editor.notices.cannotPlace, "error");
        return false;
      }
      const base = {
        id: newElementId(),
        regionId: region.id,
        meshName: hit.meshName,
        position: hit.position,
        normal: hit.normal,
        uv: hit.uv,
        rotation: 0,
        opacity: 1,
        hidden: false,
        locked: false,
      };
      let element: DesignElement;
      if (pending.type === "logo") {
        const logo = config.logos.find((l) => l.id === pending.logoId);
        if (!logo) return false;
        element = {
          ...base,
          type: "logo",
          logoId: logo.id,
          widthCm: opts?.widthCm
            ? clampLogoWidth(opts.widthCm, config.limits.logoWidthCm)
            : fitLogoWidthCm(hit.thickness, config.limits.logoWidthCm, {
                verticalRoom: hit.verticalRoom,
                aspectRatio: logo.aspectRatio,
              }),
          tintColorId: logo.tintable
            ? (contrastingColorId(config, doc, hit.meshName, logo.colorIds) ?? null)
            : null,
        };
      } else {
        const fontId = config.fonts[0]?.id;
        const colorId = contrastingColorId(config, doc, hit.meshName);
        if (!fontId || !colorId) return false;
        element = {
          ...base,
          type: "text",
          text: t.editor.text.placeholder.slice(0, config.limits.maxTextLength),
          fontId,
          colorId,
          sizeCm: config.limits.textSizeCm.default,
          letterSpacing: 0.04,
          lineHeight: 1.1,
          align: "center",
        };
      }
      commit((d) => mapElements(d, (els) => [...els, element]));
      set({ interaction: { mode: "idle" }, selectedId: element.id });
      return true;
    },

    startDrag(elementId) {
      const el = get().doc?.elements.find((e) => e.id === elementId);
      if (!el || el.locked) return;
      set({ interaction: { mode: "dragging", elementId }, selectedId: elementId });
    },

    endDrag(hit) {
      const { interaction } = get();
      set({ interaction: { mode: "idle" } });
      if (interaction.mode !== "dragging" || !hit) return;
      get().moveElement(interaction.elementId, hit);
    },

    moveElement(id, hit, opts) {
      const { config, doc } = get();
      const el = doc?.elements.find((e) => e.id === id);
      if (!config || !doc || !el || el.locked) return false;
      const { region, reason } = resolveRegion(config, doc, hit, el.type, el.id);
      if (!region) {
        if (opts) get().notify(reason ?? t.editor.notices.cannotPlace, "error");
        return false;
      }
      const width =
        el.type === "logo" && opts?.widthCm
          ? { widthCm: clampLogoWidth(opts.widthCm, config.limits.logoWidthCm) }
          : {};
      commit((d) =>
        mapElements(d, (els) =>
          els.map((e) =>
            e.id === el.id
              ? ({
                  ...e,
                  ...width,
                  regionId: region.id,
                  meshName: hit.meshName,
                  position: hit.position,
                  normal: hit.normal,
                  uv: hit.uv,
                } as DesignElement)
              : e,
          ),
        ),
      );
      return true;
    },

    updateElement(id, patch, coalesceKey) {
      const { config } = get();
      if (!config) return;
      commit(
        (d) =>
          mapElements(d, (els) =>
            els.map((e) => (e.id === id ? ({ ...e, ...patch } as DesignElement) : e)),
          ),
        coalesceKey ? `${id}:${coalesceKey}` : undefined,
      );
    },

    removeElement(id) {
      if (!get().doc?.elements.some((e) => e.id === id)) return;
      commit((d) => mapElements(d, (els) => els.filter((e) => e.id !== id)));
      if (get().selectedId === id) set({ selectedId: null });
    },

    duplicateElement(id) {
      const { config, doc } = get();
      const el = doc?.elements.find((e) => e.id === id);
      if (!config || !doc || !el) return;
      if (doc.elements.length >= config.limits.maxElements) {
        get().notify(t.editor.notices.maxElements(config.limits.maxElements), "error");
        return;
      }
      const region = config.regions.find((r) => r.id === el.regionId);
      const used = doc.elements.filter((e) => e.regionId === el.regionId).length;
      if (region && used >= region.maxElements) {
        get().notify(t.editor.notices.regionFull(region.label, region.maxElements), "error");
        return;
      }
      // Offset the copy slightly down the surface so it is visible; the user can then drag it.
      const copy = { ...el, id: newElementId(), locked: false } as DesignElement;
      commit((d) => mapElements(d, (els) => [...els, copy]));
      set({ selectedId: copy.id });
      get().notify(t.editor.notices.duplicated);
    },

    moveLayer(id, direction) {
      commit((d) =>
        mapElements(d, (els) => {
          const i = els.findIndex((e) => e.id === id);
          if (i < 0) return els;
          const out = [...els];
          const [el] = out.splice(i, 1);
          const target =
            direction === "top"
              ? out.length
              : direction === "bottom"
                ? 0
                : direction === "up"
                  ? Math.min(out.length, i + 1)
                  : Math.max(0, i - 1);
          out.splice(target, 0, el!);
          return out;
        }),
      );
    },

    setLayerOrder(idsTopFirst) {
      const els = get().doc?.elements ?? [];
      const rank = new Map([...idsTopFirst].reverse().map((id, i) => [id, i]));
      // Ignore stale lists (an element added or removed mid-drag) and no-op drops.
      if (els.length !== rank.size || els.some((e) => !rank.has(e.id))) return;
      if (els.every((e, i) => rank.get(e.id) === i)) return;
      commit((d) =>
        mapElements(d, (list) => [...list].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)),
      );
    },

    select: (id) => set({ selectedId: id }),

    undo() {
      const { past, doc, future } = get();
      const prev = past[past.length - 1];
      if (!prev || !doc) return;
      set({
        doc: prev,
        past: past.slice(0, -1),
        future: [doc, ...future],
        lastCoalesce: null,
        dirty: true,
        selectedId: prev.elements.some((e) => e.id === get().selectedId) ? get().selectedId : null,
      });
    },

    redo() {
      const { past, doc, future } = get();
      const next = future[0];
      if (!next || !doc) return;
      set({
        doc: next,
        past: [...past, doc],
        future: future.slice(1),
        lastCoalesce: null,
        dirty: true,
        selectedId: next.elements.some((e) => e.id === get().selectedId) ? get().selectedId : null,
      });
    },

    requestView: (view) => set({ cameraRequest: { view, nonce: Date.now() } }),
    setDesign: (design) => set({ design }),
    setSave: (save) => set({ save }),
    markClean: () => set({ dirty: false }),
    notify: (message, tone = "info") => set({ notice: { id: ++noticeId, tone, message } }),
  };
});

/**
 * Camera zoom, outside the document: buttons send requests, the camera rig reports the level
 * (100% = the product's front preset distance) as the user dollies with wheel or pinch too.
 */
interface ViewState {
  /** The garment meshes are loaded, so spots can be resolved to surface points. */
  garmentReady: boolean;
  zoom: number;
  zoomRequest: { action: "in" | "out" | "reset"; nonce: number } | null;
  setZoom(zoom: number): void;
  requestZoom(action: "in" | "out" | "reset"): void;
}
export const useViewStore = create<ViewState>()((set) => ({
  garmentReady: false,
  zoom: 1,
  zoomRequest: null,
  setZoom: (zoom) => set({ zoom }),
  requestZoom: (action) => set({ zoomRequest: { action, nonce: Date.now() } }),
}));

/** Transient drag preview — updated at pointer rate, never recorded in history. */
interface DragState {
  hit: SurfaceHit | null;
  valid: boolean;
  setHit(hit: SurfaceHit | null, valid: boolean): void;
}
export const useDragStore = create<DragState>()((set) => ({
  hit: null,
  valid: false,
  setHit: (hit, valid) => set({ hit, valid }),
}));

/** Hover preview while placing. */
export const useHoverStore = create<DragState>()((set) => ({
  hit: null,
  valid: false,
  setHit: (hit, valid) => set({ hit, valid }),
}));
