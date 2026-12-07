import { mn, type Messages } from "./mn";

/**
 * The storefront speaks Mongolian. To add English: create `en.ts` typed `Messages`, move the
 * store routes under an `app/[lang]` segment (see Next's internationalization guide) and pick the
 * dictionary from that param. Components keep reading `t`, so call sites do not change.
 */
export const LOCALE = "mn";

export const t: Messages = mn;

export type { Messages };
