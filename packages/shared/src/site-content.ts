import { z } from "zod";

/**
 * Editable storefront content (Admin › Content): the text and photography of each Home section.
 * One schema per section, used by the admin form and re-checked by the API. A section nobody has
 * edited shows `HOME_CONTENT_DEFAULTS`, which ships with the web app's built-in photos.
 *
 * Images are references, not URLs: an uploaded asset (`assetId`) or one of the stock photos below
 * (`stock`). The API resolves them to `SiteImageDto` (URL + size), so stored content keeps working
 * if the file storage moves.
 */

const CDN = "https://res.cloudinary.com/nqrfuwg3/image/upload/f_auto,q_auto/ufestore/";

/**
 * The launch photography, stored once in the store's Cloudinary account (uploaded through
 * Admin › Content, content-addressed). Defaults point here, so a fresh database shows the same
 * photos without uploading anything. `storageKey` lets storage housekeeping (`storage:gc`) keep
 * these files even when no Asset row in that database refers to them.
 */
const stockImage = (hash: string, width: number, height: number) => ({
  url: `${CDN}images/${hash.slice(0, 2)}/${hash}`,
  storageKey: `images/${hash.slice(0, 2)}/${hash}.png`,
  width,
  height,
});
export const STOCK_SITE_IMAGES = {
  "hero-blue-desktop": stockImage(
    "0c264ccda1bb6c5d4359338a84f0a73561fabe944544b9daf0d8c7d7636b7a85",
    5760,
    3040,
  ),
  "hero-blue-mobile": stockImage(
    "fc572585b0837ad58fb843ca0ea35c9754e306f7f9da1a6d0bd664507f6aad6a",
    1560,
    2640,
  ),
  "hero-cean-desktop": stockImage(
    "8e69c64245a179ca2ab5dca6819effb00096c5abe84cfc82ce990a91566f78aa",
    5760,
    3040,
  ),
  "hero-cean-mobile": stockImage(
    "a797a30f28e07b9fa1d14731fe19911a2e37c261ae5ed9f7e4db42bfb3cb2daa",
    1560,
    2640,
  ),
  "hero-white-desktop": stockImage(
    "b51694dd541dd2c6ff768a159bc3fcb7f2079d3f261062bf22cc6dc898c257f4",
    5760,
    3040,
  ),
  "hero-white-mobile": stockImage(
    "7c89f627e353b39e5d10b314e7ff6bcb456f62b381213ea07a3c236397b05ce5",
    1560,
    2640,
  ),
  "closeup-1": stockImage(
    "a516a99cebfa25916ff146885a7153974b432aa15ccead7e479038abda01fffe",
    1200,
    1920,
  ),
  "closeup-2": stockImage(
    "ac74cad781b5cd24e4b7fe7f50346390dd7e7d22ca66f90994e7e5df2b4fed5e",
    480,
    600,
  ),
  "closeup-3": stockImage(
    "fc505658bc42152b6a7f0a1d96ccd1af7e0217c8e0ad3c272066d3fcba9fbae2",
    480,
    600,
  ),
  "closeup-4": stockImage(
    "3936e43662d4f6f822bd3f4e09d7de2e3a2d52feec2f30db98704a18e8d4629e",
    480,
    600,
  ),
  "collection-hoodies": stockImage(
    "567580353355b8de24660e73e415322b36d4e1eb09c5bfecde97357ab6564d47",
    1840,
    2400,
  ),
  "collection-tshirts": stockImage(
    "76dd500a3b6e9913151f0b34ccbc398e518cbfd8a987dddb7284c18554840b6c",
    1840,
    2400,
  ),
  "collection-accessories": stockImage(
    "d1711de084acc3ec1153ab9d63a9ef2d724d58adc9674bfdc5b91043e61c40b0",
    1840,
    2400,
  ),
  "collection-featured": stockImage(
    "3cd76b7d9c45a608587488e63cfc968c613a981381e1b7bfabc8c303b0f4fbcb",
    1840,
    2400,
  ),
  "package-hoodie": stockImage(
    "ecad28e3c7afdfb59c5557f5f054546d35c8bf4f9a98940d64baad3e6f19e5f8",
    2230,
    2820,
  ),
  "package-tshirt": stockImage(
    "35a41864a0a62db46c9b342ff4ef2b9d85f5c9187983b6c4a9993b3b67da08c3",
    2232,
    2820,
  ),
} as const;
export type StockSiteImage = keyof typeof STOCK_SITE_IMAGES;

const isStock = (s: string): s is StockSiteImage => Object.hasOwn(STOCK_SITE_IMAGES, s);

/**
 * An image slot as stored and sent by the admin: exactly one of `assetId` / `stock`, plus alt
 * text. Extra fields (the resolved `url`, `width`, `height`) are accepted and dropped, so the
 * admin can send back what it received.
 */
export const siteImageInputSchema = z
  .object({
    assetId: z.string().trim().min(1).max(40).nullish(),
    stock: z.string().nullish(),
    alt: z.string().trim().max(200).default(""),
  })
  .refine((v) => !!v.assetId !== !!v.stock, "Choose an uploaded image or a stock one")
  .refine((v) => !v.stock || isStock(v.stock), "Unknown stock image")
  .transform((v) =>
    v.assetId ? { assetId: v.assetId, alt: v.alt } : { stock: v.stock!, alt: v.alt },
  );
export type SiteImageInput = z.input<typeof siteImageInputSchema>;
export type SiteImageRef = z.output<typeof siteImageInputSchema>;

/** An image slot as the storefront receives it. */
export interface SiteImageDto {
  url: string;
  width: number;
  height: number;
  alt: string;
  /** The uploaded asset, or null for a stock photo. */
  assetId: string | null;
  /** The stock photo (`STOCK_SITE_IMAGES`), or null for an upload. */
  stock: string | null;
}

const line = (max: number) => z.string().trim().min(1, "Required").max(max);
const optional = (max: number) => z.string().trim().max(max);
const img = siteImageInputSchema;

/** Scroll-story steps are tied to the 3D choreography (blank → … → packed): always seven. */
export const STORY_STEP_COUNT = 7;
/** The close-up layout: one large shot, then three stacked from the top. */
export const CLOSE_UP_SHOT_COUNT = 4;

export const homeSectionSchemas = {
  hero: z.object({
    eyebrow: optional(60),
    title: line(60),
    body: optional(300),
    /** Each slide: a landscape crop for desktop and a portrait crop for phones. */
    slides: z
      .array(z.object({ desktop: img, mobile: img }))
      .min(1)
      .max(6),
  }),
  story: z.object({
    eyebrow: optional(60),
    /** Set under the chest logo on the story garment. */
    lettering: optional(20),
    steps: z
      .array(z.object({ title: line(80), body: line(400), stageTag: optional(40) }))
      .length(STORY_STEP_COUNT),
    licensed: line(60),
    compareGood: line(120),
    compareBad: line(120),
    makeTitle: line(80),
    makeBody: line(300),
    makeCta: line(40),
    exportTitle: line(80),
    exportBody: line(300),
  }),
  yourTurn: z.object({ eyebrow: optional(80), title: line(60), body: optional(300) }),
  closeUp: z.object({
    chapter: optional(40),
    title: line(40),
    colourways: optional(60),
    featureTitle: line(80),
    featureBody: line(400),
    cta: line(40),
    shots: z.array(z.object({ image: img, colour: line(30) })).length(CLOSE_UP_SHOT_COUNT),
  }),
  collections: z.object({
    eyebrow: optional(60),
    title: line(80),
    titleShort: line(60),
    body: optional(300),
    cta: line(40),
    featured: line(40),
    featuredShort: line(20),
    /** Card photos by category slug, plus `featured` for the featured card; others keep a tone. */
    images: z
      .array(
        z.object({
          key: z
            .string()
            .trim()
            .min(1)
            .max(60)
            .regex(/^[a-z0-9-]+$/, "Category slug or “featured”"),
          image: img,
        }),
      )
      .max(12)
      .refine((a) => new Set(a.map((i) => i.key)).size === a.length, "Each card once"),
  }),
  featured: z.object({ title: line(60) }),
  mission: z.object({
    /** Shown on up to two lines, typed out letter by letter. */
    titleLines: z.array(line(30)).min(1).max(2),
    paragraphs: z.array(line(600)).min(1).max(4),
  }),
  ending: z.object({
    eyebrow: optional(60),
    titleA: line(30),
    titleB: optional(30),
    pickup: optional(200),
    /** Packed products that drop in, left then right. */
    packages: z
      .array(z.object({ image: img }))
      .min(1)
      .max(2),
  }),
  track: z.object({ eyebrow: optional(60), title: line(60), body: optional(300) }),
} as const;

export type HomeSectionKey = keyof typeof homeSectionSchemas;
export const HOME_SECTION_KEYS = Object.keys(homeSectionSchemas) as HomeSectionKey[];
export const isHomeSectionKey = (k: string): k is HomeSectionKey =>
  Object.hasOwn(homeSectionSchemas, k);

/** What the admin sends for a section. */
export type HomeSectionInput<K extends HomeSectionKey> = z.input<(typeof homeSectionSchemas)[K]>;
/** A validated section, as stored (image slots are references). */
export type HomeSectionData<K extends HomeSectionKey> = z.output<(typeof homeSectionSchemas)[K]>;

/** Replaces every image reference in `T` with its resolved form. */
export type ResolveImages<T> = T extends SiteImageRef
  ? SiteImageDto
  : T extends readonly (infer U)[]
    ? ResolveImages<U>[]
    : T extends object
      ? { [P in keyof T]: ResolveImages<T[P]> }
      : T;

/** A section as the storefront renders it. */
export type HomeSectionDto<K extends HomeSectionKey> = ResolveImages<HomeSectionData<K>>;
export type HomeContentDto = { [K in HomeSectionKey]: HomeSectionDto<K> };
export type HomeContentData = { [K in HomeSectionKey]: HomeSectionData<K> };

/** One section in Admin › Content: its current content and whether it differs from the default. */
export interface AdminHomeSectionDto<K extends HomeSectionKey = HomeSectionKey> {
  key: K;
  content: HomeSectionDto<K>;
  /** False while the section shows the built-in default. */
  custom: boolean;
  updatedAt: string | null;
}
export type AdminHomeContentDto = { [K in HomeSectionKey]: AdminHomeSectionDto<K> };

/** True for a stored image reference (as opposed to any other object in a section). */
export const isSiteImageRef = (v: unknown): v is SiteImageRef =>
  typeof v === "object" &&
  v !== null &&
  "alt" in v &&
  ("assetId" in v || "stock" in v) &&
  !Array.isArray(v);

/**
 * Resolves every image reference in a section. `asset` returns the URL and size of an uploaded
 * image, or null when it is gone (the caller then falls back to the default).
 */
export function resolveSiteImages<T>(
  data: T,
  asset: (id: string) => Omit<SiteImageDto, "alt" | "assetId" | "stock"> | null,
): ResolveImages<T> | null {
  let missing = false;
  const walk = (v: unknown): unknown => {
    if (isSiteImageRef(v)) {
      if ("stock" in v && v.stock && isStock(v.stock)) {
        const { url, width, height } = STOCK_SITE_IMAGES[v.stock];
        return { url, width, height, alt: v.alt, assetId: null, stock: v.stock };
      }
      const found = "assetId" in v && v.assetId ? asset(v.assetId) : null;
      if (!found) {
        missing = true;
        return null;
      }
      return { ...found, alt: v.alt, assetId: (v as { assetId: string }).assetId, stock: null };
    }
    if (Array.isArray(v)) return v.map(walk);
    if (typeof v === "object" && v !== null)
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const out = walk(data);
  return missing ? null : (out as ResolveImages<T>);
}

/** Every uploaded asset a section refers to. */
export function siteImageAssetIds(data: unknown): string[] {
  const ids: string[] = [];
  const walk = (v: unknown) => {
    if (isSiteImageRef(v)) {
      if ("assetId" in v && v.assetId) ids.push(v.assetId);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === "object" && v !== null) Object.values(v).forEach(walk);
  };
  walk(data);
  return [...new Set(ids)];
}

/* Defaults ------------------------------------------------------------------------------------ */

const stock = (name: StockSiteImage, alt = "") => ({ stock: name, alt });

/** What Home shows until a section is edited: the launch copy and the stock photos. */
export const HOME_CONTENT_DEFAULTS: HomeContentData = {
  hero: {
    eyebrow: "Албан ёсны дэлгүүр",
    title: "UFE Store",
    body: "Өнгө, загвар, логоо сонгон өөрийн хүссэн мерчийг бүтээгээрэй.",
    slides: (["blue", "cean", "white"] as const).map((n) => ({
      desktop: stock(`hero-${n}-desktop`),
      mobile: stock(`hero-${n}-mobile`),
    })),
  },
  story: {
    eyebrow: "UFE Store",
    lettering: "EST. 1924",
    steps: [
      {
        title: "Сургуулийнхаа өнгө төрхийг илэрхийлнэ",
        body: "UFE-ийн өнгө төрх, бэлгэ тэмдэг шингэсэн бүтээгдэхүүнүүдийг өдөр тутмын хэрэглээндээ сонгох боломжтой.",
        stageTag: "Хоосон загвар",
      },
      {
        title: "Өнгөний сонголт",
        body: "Бүтээгдэхүүнийхээ өнгийг сонгоорой. Сонгосон өнгө тухайн бүтээгдэхүүний бүх хэсэгт жигд хэрэглэгдэнэ.",
        stageTag: "",
      },
      {
        title: "Логоны зөв хэрэглээ",
        body: "Бүтээгдэхүүн бүрд СЭЗИС-ийн батлагдсан логог зөв хэмжээ, өнгө, харьцаагаар ашиглана. Ингэснээр сургуулийн бэлгэ тэмдэг анхны төрхөө хадгална.",
        stageTag: "Цээжин дээрх лого",
      },
      {
        title: "Загвартаа өөрийн онцлогийг нэмээрэй",
        body: "Нэр, анги, салбар, төгссөн он зэрэг өөрт хамаарах бичээсээ нэмж, өөрт таалагдсан фонтоо сонгоорой. Бүтээгдэхүүнийхээ загварт өөрийн өнгө аясыг ингэж шингээж болно.",
        stageTag: "Ханцуйн лого",
      },
      {
        title: "Загвараа хэрхэн авах вэ?",
        body: "Загвараа бэлэн болгосны дараа UFE Store-оор хэвлүүлэх эсвэл файлаа татаж авах боломжтой.",
        stageTag: "Ар талын зураг",
      },
      {
        title: "Загвараа бусадтай хуваалцаарай",
        body: "Бэлэн болсон загвараа бусадтай хуваалцах боломжтой. Тэд таны хуваалцсан загварыг нэг товшилтоор сонгон захиална.",
        stageTag: "Эцсийн загвар",
      },
      {
        title: "Байгууллага, хамт олны захиалга",
        body: "Сургууль, салбар, алба нэгж, анги, клубийн хэрэгцээ, онцлогт тохирсон загварыг хамтран боловсруулж, бүтээгдэхүүнийг захиалгаар бэлтгэнэ.",
        stageTag: "Савлагаа",
      },
    ],
    licensed: "Албан ёсны лицензтэй",
    compareGood: "Батлагдсан лого — зөв хэмжээ, өнгө, харьцаатай",
    compareBad: "Буруу хувилбар — гажсан, бүдэг эсвэл зөвшөөрөлгүй",
    makeTitle: "UFE Store-оор хэвлүүлэх",
    makeBody:
      "Бид загварыг тань хэвлэж, бүтээгдэхүүний чанарыг шалган бэлтгэнэ. Та хүргүүлж авах эсвэл дэлгүүрээс өөрөө очиж авах боломжтой.",
    makeCta: "Захиалах",
    exportTitle: "Загварын файлаа татах",
    exportBody:
      "PNG · PDF · SVG форматаар татаж аваад өөрийн сонгосон газраа хэвлүүлээрэй. Гаднын хэвлэлтэд ашиглахдаа логоны хэрэглээний нөхцөлийг мөрдөнө үү.",
  },
  yourTurn: {
    eyebrow: "3D загварын студи · туршаад үз",
    title: "Одоо таны ээлж.",
    body: "Хувцсаа сонгоод өнгө, лого, бичээсээ өөрөө тохируул. Үр дүнг 3D-ээр шууд хар. Бүртгэл шаардлагагүй.",
  },
  closeUp: {
    chapter: "Ойроос",
    title: "Чинийх.",
    colourways: "Өнгөний сонголтууд",
    featureTitle: "Нэр, анги, төгсөлтийн он",
    featureBody:
      "Нэр, анги, салбар, төгссөн он болон бусад өөрийн мэдээллээ бүтээгдэхүүн дээрээ нэмж болно. Боломжит фонтуудаас сонгон, өөрийн болон хамт олныхоо онцлогийг шингээсэн загвар бүтээгээрэй.",
    cta: "Загвараа тохируулах",
    shots: [
      {
        image: stock("closeup-1", "Кобальт цэнхэр UFE худи өмссөн оюутан"),
        colour: "Кобальт",
      },
      { image: stock("closeup-2", "Хар UFE худи өмссөн оюутан"), colour: "Хар" },
      {
        image: stock("closeup-3", "Цагаан UFE худи, цэнхэр бичээстэй"),
        colour: "Цагаан",
      },
      {
        image: stock("closeup-4", "Ногоон UFE худи өмссөн оюутан"),
        colour: "Ногоон",
      },
    ],
  },
  collections: {
    eyebrow: "Бүтээгдэхүүний төрөл",
    title: "UFE Store-ийн бүтээгдэхүүнүүд",
    titleShort: "UFE Store-ийн бүтээгдэхүүнүүд",
    body: "Оюутан, төгсөгчид болон сургуулийн хамт олны сонгон хэрэглэдэг UFE мерчийн бүтээгдэхүүнүүдтэй танилцаарай.",
    cta: "Бүх барааг үзэх",
    featured: "Сарын онцлох",
    featuredShort: "Онцлох",
    images: [
      { key: "hoodies", image: stock("collection-hoodies") },
      { key: "t-shirts", image: stock("collection-tshirts") },
      { key: "accessories", image: stock("collection-accessories") },
      { key: "featured", image: stock("collection-featured") },
    ],
  },
  featured: { title: "Онцлох бараа" },
  mission: {
    titleLines: ["Зорилго &", "зарчим"],
    paragraphs: [
      "UFE Store бол СЭЗИС-ийн нэр, лого, бэлгэ тэмдгийг албан ёсоор ашигладаг цорын ганц дэлгүүр. Бид оюутан, төгсөгч, багш, ажилтан бүрд сургуулиараа бахархан өмсөх жинхэнэ бүтээгдэхүүнийг хүргэхийг зорьдог.",
      "Загвараа та өөрөө бүтээнэ. Зөвхөн батлагдсан лого хэвлэгдэж, бүтээгдэхүүн бүр чанарын шалгалт дамжин таны гарт очно. 1924 оноос эхэлсэн түүхээ шинэ үеийнхэнтэйгээ хамт үргэлжлүүлье.",
    ],
  },
  ending: {
    eyebrow: "2026/27 оны хичээлийн жил",
    titleA: "Өмсөхөд",
    titleB: "бэлэн.",
    pickup: "Хүргүүлэх эсвэл СЭЗИС-ийн C байрнаас очиж авах.",
    packages: [
      {
        image: stock("package-hoodie", "Уутанд савлагдсан цэнхэр UFE цахилгаантай худи"),
      },
      {
        image: stock("package-tshirt", "Уутанд савлагдсан хар UFE футболк, ирвэсийн зурагтай"),
      },
    ],
  },
  track: {
    eyebrow: "Захиалгын мэдээлэл",
    title: "Захиалгаа шалгах",
    body: "Захиалгын дугаар болон утасны дугаараа оруулж, захиалгынхаа явцыг харах боломжтой.",
  },
};

/** Default content with its stock photos resolved (no uploads involved). */
export function defaultHomeContent(): HomeContentDto {
  return Object.fromEntries(
    HOME_SECTION_KEYS.map((k) => [k, resolveSiteImages(HOME_CONTENT_DEFAULTS[k], () => null)!]),
  ) as HomeContentDto;
}
