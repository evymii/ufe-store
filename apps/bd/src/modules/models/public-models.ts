import { PUBLIC_MODEL_SOURCES, type PublicModelSource } from "@ums/shared";
import type { PrepareOptions } from "./model-preparation";

/**
 * The garment models the store publishes: one raw download per `apps/fd/public/<source>/`
 * folder (git-ignored, licensed). `pnpm --filter @ums/backend models:sync` prepares each file
 * (mesh names, size, tintable textures), optimises it for the web and publishes it to storage
 * (Cloudinary) as a 3D model; any other model is archived. Customers never load the raw files.
 */
export interface PublicModelSpec {
  /** The model's name in the admin and the studio. */
  name: string;
  /**
   * A live model with this name and no source yet is this folder's model, published before the
   * sync existed: it is tagged, not uploaded again.
   */
  adoptName?: string;
  prepare: PrepareOptions;
}

/**
 * Real garment heights in metres (size L, hood up where there is one); the downloads use mixed
 * units. Print sizes are in centimetres on the model, so this keeps a 8 cm logo 8 cm on all.
 * Textures stay as authored: the optimiser picks the web encoding that fits the storage plan.
 */
const HEIGHT = { hoodie: 0.8, zipup: 0.8, longsleeve: 0.74, tshirt: 0.72 };

/** Pattern-piece names shared by the downloads (keys are the original node names). */
const PANELS = {
  "pattern-front": "Body",
  "pattern-back": "Back",
  "pattern-sleeve-left": "LeftSleeve",
  "pattern-sleeve-right": "RightSleeve",
  "inside-walls": "Lining",
};
const HOOD = {
  "pattern-hood-right": "HoodRight",
  "pattern-hood-left": "HoodLeft",
  "pattern-cuff-right": "RightCuff",
  "pattern-cuff-left": "LeftCuff",
  "pattern-waistband": "Waistband",
};
/** Drawstrings, named in Polish in the downloads (spaces or underscores: names are sanitised). */
const DRAWSTRINGS = {
  "Korpus_·_Lewy_sznurek_kaptura": "LeftDrawstring",
  "Końcówka_początkowa_·_Lewy_sznurek_kaptura": "LeftAgletTop",
  "Końcówka_końcowa_·_Lewy_sznurek_kaptura": "LeftAgletEnd",
  "Korpus_·_Prawy_sznurek_kaptura": "RightDrawstring",
  "Końcówka_początkowa_·_Prawy_sznurek_kaptura": "RightAgletTop",
  "Końcówka_końcowa_·_Prawy_sznurek_kaptura": "RightAgletEnd",
};
const CORDS = ["LeftDrawstring", "RightDrawstring"];

export const PUBLIC_MODELS: Record<PublicModelSource, PublicModelSpec> = {
  hoodie: {
    name: "UFE Pullover Hoodie",
    adoptName: "UFE Pullover Hoodie",
    prepare: {
      rename: {
        ...PANELS,
        ...HOOD,
        ...DRAWSTRINGS,
        "pattern-hood-center": "HoodCenter",
        "pattern-pocket": "Pocket",
      },
      nonMetal: CORDS,
      targetHeight: HEIGHT.hoodie,
    },
  },
  longsleeve: {
    name: "UFE Longsleeve",
    prepare: { rename: { ...PANELS, "pattern-collar": "Collar" }, targetHeight: HEIGHT.longsleeve },
  },
  tshirt: {
    name: "UFE T-shirt",
    prepare: { rename: { ...PANELS, "pattern-collar": "Collar" }, targetHeight: HEIGHT.tshirt },
  },
  zipup: {
    name: "UFE Zip-up Hoodie",
    prepare: {
      rename: {
        ...PANELS,
        ...HOOD,
        ...DRAWSTRINGS,
        // Split front. Every model needs a "Body" or "Front" mesh; the studio groups
        // Front + FrontRight into one "Front" colour zone.
        "pattern-front-left": "Front",
        "pattern-front-right": "FrontRight",
        "pattern-pocket-left": "LeftPocket",
        "pattern-pocket-right": "RightPocket",
        "Taśma_·_zipper-front": "ZipperTape",
        "Zęby_·_zipper-front": "ZipperTeeth",
        "Suwak_·_zipper-front": "ZipperSlider",
        "Końcowe_stopery_·_zipper-front": "ZipperStops",
        "Taśma_·_zipper-waistband": "ZipperTapeHem",
        "Zęby_·_zipper-waistband": "ZipperTeethHem",
        "Początkowy_trzpień_wsuwany_·_zipper-waistband": "ZipperPin",
        "Początkowy_trzpień_pudełka_·_zipper-waistband": "ZipperBoxPin",
        "Początkowe_pudełko_ustalające_·_zipper-waistband": "ZipperBox",
      },
      nonMetal: CORDS,
      targetHeight: HEIGHT.zipup,
    },
  },
};

export interface ExistingModel {
  id: string;
  name: string;
  publicSource: string | null;
  /** Products whose 3D setup uses it. */
  productCount: number;
}

export interface SyncPlan {
  /** Folders with a file and no model yet: prepare and upload. */
  upload: PublicModelSource[];
  /** Folders whose model exists: re-upload only when asked (`--replace`). */
  existing: { source: PublicModelSource; id: string }[];
  /** Models published before the sync: tag them with their folder. */
  adopt: { source: PublicModelSource; id: string }[];
  /** Models from no public folder: archive. */
  archive: ExistingModel[];
  /** Models from no public folder that products still use: left alone, reported. */
  blocked: ExistingModel[];
}

/**
 * What a sync does, given the live models and the public folders that hold a file. A folder
 * without a file keeps its model (nothing to publish, nothing removed).
 */
export function planSync(
  models: ExistingModel[],
  present: readonly PublicModelSource[],
  specs: Record<PublicModelSource, PublicModelSpec> = PUBLIC_MODELS,
): SyncPlan {
  const plan: SyncPlan = { upload: [], existing: [], adopt: [], archive: [], blocked: [] };
  const claimed = new Set<string>();
  for (const source of PUBLIC_MODEL_SOURCES) {
    const tagged = models.find((m) => m.publicSource === source);
    const adoptable =
      !tagged && specs[source].adoptName
        ? models.find((m) => m.publicSource === null && m.name === specs[source].adoptName)
        : undefined;
    const model = tagged ?? adoptable;
    if (model) {
      claimed.add(model.id);
      if (adoptable) plan.adopt.push({ source, id: model.id });
      plan.existing.push({ source, id: model.id });
    } else if (present.includes(source)) plan.upload.push(source);
  }
  for (const m of models) {
    if (claimed.has(m.id)) continue;
    (m.productCount > 0 ? plan.blocked : plan.archive).push(m);
  }
  return plan;
}
