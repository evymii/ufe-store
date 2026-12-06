import {
  CLOSE_UP_SHOT_COUNT,
  STORY_STEP_COUNT,
  defaultHomeContent,
  type HomeSectionKey,
} from "@ums/shared";

/**
 * How Admin › Content lays out each Home section's form. The rules (required text, lengths, list
 * sizes) live in the shared `homeSectionSchemas`; this only names and orders the fields and says
 * what each image is for.
 */
export type ContentField =
  | {
      kind: "text";
      key: string;
      label: string;
      hint?: string;
      multiline?: boolean;
      optional?: boolean;
    }
  | { kind: "image"; key: string; label: string; hint: string }
  /** A card key in Collections: a category slug or "featured". */
  | { kind: "card"; key: string; label: string }
  | {
      kind: "texts";
      key: string;
      label: string;
      itemLabel: string;
      min: number;
      max: number;
      multiline?: boolean;
    }
  | {
      kind: "list";
      key: string;
      label: string;
      itemLabel: string;
      min: number;
      max: number;
      fields: ContentField[];
      /** A new item starts as a copy of this one (its photos are then replaced). */
      template: () => unknown;
    };

export interface ContentSection {
  key: HomeSectionKey;
  title: string;
  description: string;
  fields: ContentField[];
}

const defaults = defaultHomeContent();
const text = (key: string, label: string, extra: Partial<ContentField> = {}) =>
  ({ kind: "text", key, label, ...extra }) as ContentField;
const optional = (key: string, label: string, extra: Partial<ContentField> = {}) =>
  text(key, label, { optional: true, ...extra } as Partial<ContentField>);

/** Home top to bottom, as on the page. */
export const CONTENT_SECTIONS: ContentSection[] = [
  {
    key: "hero",
    title: "Hero",
    description: "Full-bleed photos at the top of Home, with the headline over them.",
    fields: [
      optional("eyebrow", "Eyebrow"),
      text("title", "Headline"),
      optional("body", "Text", { multiline: true }),
      {
        kind: "list",
        key: "slides",
        label: "Photos",
        itemLabel: "Photo",
        min: 1,
        max: 6,
        template: () => defaults.hero.slides[0],
        fields: [
          {
            kind: "image",
            key: "desktop",
            label: "Desktop (landscape)",
            hint: "2880 × 1520 px or larger, 19:10",
          },
          {
            kind: "image",
            key: "mobile",
            label: "Phone (portrait)",
            hint: "1560 × 2640 px, 13:22",
          },
        ],
      },
    ],
  },
  {
    key: "story",
    title: "Scroll story",
    description:
      "The seven steps beside the turning 3D hoodie. The number of steps is fixed by the animation.",
    fields: [
      optional("eyebrow", "Eyebrow"),
      optional("lettering", "Lettering under the chest logo", { hint: "e.g. EST. 1924" }),
      {
        kind: "list",
        key: "steps",
        label: "Steps",
        itemLabel: "Step",
        min: STORY_STEP_COUNT,
        max: STORY_STEP_COUNT,
        template: () => defaults.story.steps[0],
        fields: [
          text("title", "Title"),
          text("body", "Text", { multiline: true }),
          optional("stageTag", "Tag on the 3D stage"),
        ],
      },
      text("licensed", "Step 1 badge"),
      text("compareGood", "Step 3 · approved logo"),
      text("compareBad", "Step 3 · copied logo"),
      text("makeTitle", "Step 5 · print with us, title"),
      text("makeBody", "Step 5 · print with us, text", { multiline: true }),
      text("makeCta", "Step 5 · print with us, button"),
      text("exportTitle", "Step 5 · download, title"),
      text("exportBody", "Step 5 · download, text", { multiline: true }),
    ],
  },
  {
    key: "closeUp",
    title: "Close-up (Чинийх.)",
    description: "One large photo and three stacked beside it, each named by its colour.",
    fields: [
      optional("chapter", "Chapter label"),
      text("title", "Headline", { hint: "A final full stop is shown in brand blue." }),
      optional("colourways", "Colour list label (screen readers)"),
      text("featureTitle", "Card title"),
      text("featureBody", "Card text", { multiline: true }),
      text("cta", "Card button"),
      {
        kind: "list",
        key: "shots",
        label: "Photos",
        itemLabel: "Photo",
        min: CLOSE_UP_SHOT_COUNT,
        max: CLOSE_UP_SHOT_COUNT,
        template: () => defaults.closeUp.shots[0],
        fields: [
          {
            kind: "image",
            key: "image",
            label: "Photo",
            hint: "Photo 1: 1200 × 1920 px (5:8). Photos 2–4: 480 × 600 px (4:5).",
          },
          text("colour", "Colour name"),
        ],
      },
    ],
  },
  {
    key: "yourTurn",
    title: "Your turn",
    description: "The 3D picker section: garment and colour come from the products.",
    fields: [
      optional("eyebrow", "Eyebrow"),
      text("title", "Headline"),
      optional("body", "Text", { multiline: true }),
    ],
  },
  {
    key: "collections",
    title: "Collections",
    description:
      "The card stack of categories and the featured product. A card without a photo keeps its colour.",
    fields: [
      optional("eyebrow", "Eyebrow"),
      text("title", "Headline (desktop)"),
      text("titleShort", "Headline (phone)"),
      optional("body", "Text", { multiline: true }),
      text("cta", "Button"),
      text("featured", "Featured card name"),
      text("featuredShort", "Featured card name (short)"),
      {
        kind: "list",
        key: "images",
        label: "Card photos",
        itemLabel: "Card",
        min: 0,
        max: 12,
        template: () => ({ key: "", image: defaults.collections.images[0]!.image }),
        fields: [
          { kind: "card", key: "key", label: "Card" },
          { kind: "image", key: "image", label: "Photo", hint: "1840 × 2400 px (23:30)" },
        ],
      },
    ],
  },
  {
    key: "featured",
    title: "Featured products",
    description: "The product row; products marked “featured” appear here.",
    fields: [text("title", "Headline")],
  },
  {
    key: "mission",
    title: "Mission",
    description: "The goal statement: a title typed out letter by letter, then paragraphs.",
    fields: [
      {
        kind: "texts",
        key: "titleLines",
        label: "Title lines",
        itemLabel: "Line",
        min: 1,
        max: 2,
      },
      {
        kind: "texts",
        key: "paragraphs",
        label: "Paragraphs",
        itemLabel: "Paragraph",
        min: 1,
        max: 4,
        multiline: true,
      },
    ],
  },
  {
    key: "ending",
    title: "Ending (Өмсөхөд бэлэн.)",
    description: "The season line, headline and the packed products that drop in and float.",
    fields: [
      optional("eyebrow", "Eyebrow"),
      text("titleA", "Headline, first word"),
      optional("titleB", "Headline, blue word"),
      optional("pickup", "Delivery note"),
      {
        kind: "list",
        key: "packages",
        label: "Packed products",
        itemLabel: "Package",
        min: 1,
        max: 2,
        template: () => defaults.ending.packages[0],
        fields: [
          {
            kind: "image",
            key: "image",
            label: "Cut-out photo",
            hint: "Transparent PNG, about 2230 × 2820 px",
          },
        ],
      },
    ],
  },
  {
    key: "track",
    title: "Order check",
    description: "The order lookup at the bottom of Home.",
    fields: [
      optional("eyebrow", "Eyebrow"),
      text("title", "Headline"),
      optional("body", "Text", { multiline: true }),
    ],
  },
];

export const contentSection = (key: string) => CONTENT_SECTIONS.find((s) => s.key === key);
