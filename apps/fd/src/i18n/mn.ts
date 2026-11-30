/**
 * Mongolian interface text, as written in the Figma file "ufe-store". Every user-facing string in
 * the storefront lives here. Product data (names, colours, categories) comes from the API, not
 * from this file. Grouped by screen/feature; functions take the values they interpolate.
 */
export const mn = {
  brand: {
    name: "UFE Store",
    mark: "UFE",
    word: "STORE",
    home: "UFE Store нүүр хуудас",
    tagline: "Санхүү эдийн засгийн их сургуулийн албан ёсны бараа бүтээгдэхүүний дэлгүүр.",
  },
  meta: {
    title: "UFE Store — Албан ёсны бараа",
    template: "%s · UFE Store",
    description:
      "Санхүү эдийн засгийн их сургуулийн албан ёсны бараа. Өнгө, лого, бичээсээ сонгоод 3D-ээр шууд хар.",
  },
  three: {
    unsupported:
      "Энэ хөтөч дээр 3D график унтарсан байна. Техник хангамжийн хурдасгуурыг асаах эсвэл өөр хөтөч ашиглана уу.",
    error: "3D харагдац ачаалж чадсангүй. Хуудсаа дахин ачаална уу.",
  },
  common: {
    startDesign: "Загвараа эхлэх",
    browseReady: "Бэлэн бараа үзэх",
    viewAll: "Бүгдийг үзэх",
    allProducts: "Бүх бараа",
    items: (n: number) => `${n} бараа`,
    pager: (current: number, total: number) =>
      `${String(current).padStart(2, "0")} / ${String(total).padStart(2, "0")}`,
    loading: "Ачаалж байна…",
    loadFailed: "Ачаалж чадсангүй. Дахин оролдоно уу.",
    play: "Тоглуулах",
    pause: "Зогсоох",
  },
  nav: {
    main: "Үндсэн цэс",
    studio: "Загвар бүтээх",
    search: "Хайх",
    language: "Хэл: Монгол",
    languageShort: "МН",
    wishlist: "Хадгалсан бараа",
    account: "Профайл",
    signIn: "Нэвтрэх",
    cart: (n: number) => (n > 0 ? `Сагс, ${n} бараа` : "Сагс"),
    tabs: { home: "Нүүр", shop: "Дэлгүүр", cart: "Сагс", account: "Профайл" },
  },
  footer: {
    shop: "Дэлгүүр",
    help: "Тусламж",
    address: "Хаяг",
    trackOrder: "Захиалга шалгах",
    sizeGuide: "Хэмжээний заавар",
    shipping: "Хүргэлт ба буцаалт",
    faq: "Түгээмэл асуулт",
    addressLines: [
      "С байрны 3 давхар, СЭЗИС",
      "БЗД 1-р хороо, Энхтайваны өргөн чөлөө-5",
      "(976) 7732-1010, 9526-9591",
    ],
    privacy: "Нууцлалын бодлого",
    terms: "Үйлчилгээний нөхцөл",
    copyright: (year: number) => `© ${year} UFE Store`,
  },
  product: {
    tag3d: "3D загвар",
    soldOut: "Дууссан",
    quickAdd: (name: string) => `${name}: сонгож сагсанд нэмэх`,
    save: (name: string) => `${name}: хадгалах`,
    unsave: (name: string) => `${name}: хадгалснаас хасах`,
  },
  home: {
    hero: {
      eyebrow: "UFE Store · Албан ёсны бараа",
      title: "Өөрийнхөөрөө бүтээ.",
      body: "Жинхэнэ UFE хувцсаа өөрөө загварчил. Өнгө, лого, бичээсээ сонгоод 3D-ээр шууд хар.",
      scrollCue: "Доош гүйлгэ",
    },
    story: {
      eyebrow: "Яагаад UFE Store гэж?",
      lettering: "ТӨГСӨГЧ 2026",
      steps: [
        {
          title: "Цорын ганц албан ёсны дэлгүүр",
          body: "UFE-ийн нэр, лого, бэлгэ тэмдгийг бүтээгдэхүүн дээр ашиглах албан ёсны эрх зөвхөн UFE Store-д бий. Эндээс авсан бараа бүр жинхэнэ.",
          stageTag: "Хоосон загвар",
        },
        {
          title: "Зөвхөн жинхэнэ лого",
          body: "Батлагдсан лого л таны хувцсан дээр очно: зөв хэмжээ, зөв өнгө, гажуудалгүй. Сургуулийн нэр хүнд жижиг зүйлээс эхэлдэг.",
          stageTag: "Батлагдсан лого",
        },
        {
          title: "Өнгөө өөрөө сонго",
          body: "Их бие, ханцуй, малгай, ханцуйн үзүүр бүрийг тус тусад нь өнгөл. Өөрчлөлт бүр 3D дээр шууд харагдана.",
          stageTag: "",
        },
        {
          title: "Нэр, дугаараа нэм",
          body: "Өөрийн бичээсийг батлагдсан фонтоор байрлуул. Энгийн атлаа зөвхөн чинийх.",
          stageTag: "",
        },
        {
          title: "Бид хийж өгье. Эсвэл файлаа ав.",
          body: "Загвар бэлэн болмогц хоёр зам байна.",
          stageTag: "Эцсийн загвар",
        },
        {
          title: "Загвараа бусадтай хуваалц",
          body: "Таны загвар бусдад ч таалагдана гэж бодож байвал нийтэл. Тэд нэг товшилтоор ижил загварыг захиална.",
          stageTag: "Хуваалцсан",
        },
        {
          title: "Хүссэн бараа чинь алга уу?",
          body: "Анги, клуб, арга хэмжээндээ зориулсан шинэ бүтээгдэхүүн хэрэгтэй бол бидэнтэй холбогд. Хамтдаа бүтээе.",
          stageTag: "Шинэ бараа",
        },
      ],
      licensed: "Албан ёсны лицензтэй",
      compareGood: "Батлагдсан лого: зөв хэмжээ, зөв өнгө",
      compareBad: "Хуулбар лого: гажсан, бүдэг, зөвшөөрөлгүй",
      zoneTag: (zone: string, colour: string) => `${zone} · ${colour}`,
      fontsLabel: "Фонт",
      recommended: "Санал болгож байна",
      makeTitle: "UFE Store-оор хийлгэх",
      makeBody: "Бид хэвлэж, чанарыг шалгана. Хүргүүлэх эсвэл очиж авах боломжтой.",
      makeCta: "Захиалах",
      exportTitle: "Файлаар татаж авах",
      exportBody:
        "PNG · PDF · SVG. Өөр газар хэвлүүлэхийн өмнө лого ашиглах нөхцөлтэй танилцаарай.",
      exportCta: "Татах",
      shareCta: "Загвараа хуваалцах",
      requestCta: "Бидэнтэй холбогдох",
      requestAlt: "Одоо загвар эхлэх",
      progress: (step: number, total: number) => `${step}-р алхам, нийт ${total}`,
    },
    yourTurn: {
      eyebrow: "3D загварын студи · туршаад үз",
      title: "Одоо таны ээлж.",
      body: "Хувцсаа сонгоод өнгө, лого, бичээсээ өөрөө тохируул. Үр дүнг 3D-ээр шууд хар. Бүртгэл шаардлагагүй.",
      garment: "Хувцас",
      bodyColour: "Их биеийн өнгө",
      sizes: (from: string, to: string) => `Хэмжээ ${from} – ${to}`,
      rotateHint: "Чирж эргүүлнэ",
      previewFailed: "3D харагдац ачаалж чадсангүй. Студийг шууд нээж болно.",
    },
    closeUp: {
      title: "Чинийх.",
      featureTitle: "Нэр, дугаар, анги",
      featureBody:
        "Цээж, ханцуй, нуруун дээрээ өөрийн бичээсийг нэм. Фонт нь батлагдсан, лого нь жинхэнэ.",
      cta: "Өөрийн нэрээр туршаад үз",
      chapter: "Ойроос",
    },
    collections: {
      eyebrow: "Цуглуулгууд",
      title: "Гүйлгээд цуглуулга бүрийг үз",
      body: "Өдөр тутмын Classic-аас цөөн тоогоор гардаг Limited хүртэл.",
      cta: "Бүх барааг үзэх",
      hint: "Гүйлгэ: дараагийн карт дээрээс нь гулсана",
      open: (name: string) => `${name} нээх`,
    },
    shared: {
      eyebrow: "Оюутнуудын загвар",
      title: "Бусдын бүтээснийг эргүүлээд үз",
      views: { ring: "Тойрог", gallery: "Галерей", list: "Жагсаалт" },
      body: "Таалагдсан загвараа нэг товшилтоор захиал, эсвэл өөрийнхөөрөө өөрчил.",
      shareCta: "Загвараа хуваалцах",
      allCta: "Бүх загвар",
      saves: (n: number) => `${n} хадгалсан`,
      sample: (n: number) => `Загвар ${String(n).padStart(2, "0")}`,
      dragHint: "Чирж эргүүлнэ",
    },
    featured: {
      title: "Онцлох бараа",
      empty: "Онцлох бараа одоогоор алга.",
      prev: "Өмнөх",
      next: "Дараах",
    },
    campus: {
      eyebrow: "Оюутнуудын үг",
      title: "Кампусаас ирсэн үг",
    },
    ending: {
      eyebrow: "2026/27 оны хичээлийн жил",
      titleA: "Өмсөхөд",
      titleB: "бэлэн.",
      pickup: "Хүргүүлэх эсвэл СЭЗИС-ийн C байрнаас очиж авах.",
    },
    track: {
      eyebrow: "Захиалга шалгах",
      title: "Бүртгэлгүй. Төвөггүй.",
      body: "Захиалгын дугаар болон утасны дугаараа оруулаад захиалгаа хаана явааг хараарай.",
      number: "Захиалгын дугаар",
      numberPlaceholder: "UFE-7KQ2M9XA",
      phone: "Утасны дугаар",
      phonePlaceholder: "9900 0000",
      submit: "Шалгах",
      notFound: "Ийм дугаар, утастай захиалга олдсонгүй. Дахин шалгана уу.",
    },
  },
} as const;

/** Shape every locale must match (string leaves widened, function signatures kept). */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => R
    : { readonly [K in keyof T]: Widen<T[K]> };

export type Messages = Widen<typeof mn>;
