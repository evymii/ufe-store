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
} as const;

/** Shape every locale must match (string leaves widened, function signatures kept). */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => R
    : { readonly [K in keyof T]: Widen<T[K]> };

export type Messages = Widen<typeof mn>;
