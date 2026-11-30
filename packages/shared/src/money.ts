/** Money is stored and transmitted as integer minor units (1/100 of the currency unit). */

/** Store currency: Mongolian tögrög. Used wherever a currency is not otherwise known. */
export const DEFAULT_CURRENCY = "MNT";

/** Currencies written with the symbol after the amount, the way Mongolian shops print prices. */
const SUFFIX_SYMBOLS: Readonly<Record<string, string>> = { MNT: "₮" };

/**
 * `160,000₮` for MNT (cents shown only when present), `$59.00` style for everything else.
 */
export function formatMoney(
  minor: number,
  currency: string = DEFAULT_CURRENCY,
  locale = "en-US",
): string {
  const amount = minor / 100;
  const suffix = SUFFIX_SYMBOLS[currency];
  if (suffix) {
    const fraction = Number.isInteger(amount) ? 0 : 2;
    const number = new Intl.NumberFormat(locale, {
      minimumFractionDigits: fraction,
      maximumFractionDigits: fraction,
    }).format(amount);
    return `${number}${suffix}`;
  }
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
}
