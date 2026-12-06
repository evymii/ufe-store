import type { ConfiguredColor, ProductConfiguration } from "@ums/shared";

/**
 * "Garment colour" = one pick that recolours the main shell of a garment (body, sleeves, hood,
 * cuffs…) while leaving accents such as linings and drawstrings at their defaults.
 *
 * The shell is derived from the published configuration, never hardcoded: it is every zone that
 * shares the primary zone's default colour. The primary zone is the one with the most colour
 * options (ties → first), which is the body on every garment we sell.
 */
function primaryZone(config: ProductConfiguration) {
  if (!config.tools.colors || config.zones.length === 0) return null;
  return config.zones.reduce((best, z) => (z.colorIds.length > best.colorIds.length ? z : best));
}

/** The palette offered for the garment colour, in palette order. Empty when colours are locked. */
export function garmentColorOptions(config: ProductConfiguration): ConfiguredColor[] {
  const zone = primaryZone(config);
  if (!zone) return [];
  const allowed = new Set(zone.colorIds);
  return config.colors.filter((c) => allowed.has(c.id));
}

/** The colour a fresh design starts in. */
export function defaultGarmentColorId(config: ProductConfiguration): string | null {
  const zone = primaryZone(config);
  return zone ? (zone.defaultColorId ?? zone.colorIds[0] ?? null) : null;
}

/**
 * Zone → colour id for every zone, with the shell switched to `colorId`.
 * Unknown or disallowed colours leave that zone at its default.
 */
export function zoneColorsFor(
  config: ProductConfiguration,
  colorId: string | null,
): Record<string, string> {
  const zone = primaryZone(config);
  const shellDefault = zone ? (zone.defaultColorId ?? zone.colorIds[0]) : undefined;
  const out: Record<string, string> = {};
  for (const z of config.zones) {
    const fallback = z.defaultColorId ?? z.colorIds[0];
    const inShell = zone && (z.defaultColorId ?? z.colorIds[0]) === shellDefault;
    const pick = inShell && colorId && z.colorIds.includes(colorId) ? colorId : fallback;
    if (pick) out[z.key] = pick;
  }
  return out;
}

/** Relative luminance (0 dark … 1 light) of a #rgb / #rrggbb colour. */
function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/**
 * Of `candidateIds`, the colour that stands out most against `againstHex` (largest luminance
 * difference), e.g. a logo tint that reads on the garment. Null when none is known.
 */
export function mostContrastingColorId(
  config: ProductConfiguration,
  candidateIds: readonly string[],
  againstHex: string,
): string | null {
  const base = luminance(againstHex);
  let best: { id: string; diff: number } | null = null;
  for (const id of candidateIds) {
    const hex = config.colors.find((c) => c.id === id)?.hex;
    if (!hex) continue;
    const diff = Math.abs(luminance(hex) - base);
    if (!best || diff > best.diff) best = { id, diff };
  }
  return best?.id ?? null;
}

/**
 * "Blank garment": every zone in its lightest permitted colour (the first scroll-story state).
 * Zones keep their default when none of their colours is known.
 */
export function blankZoneColors(config: ProductConfiguration): Record<string, string> {
  const hexById = new Map(config.colors.map((c) => [c.id, c.hex]));
  const out: Record<string, string> = {};
  for (const z of config.zones) {
    let best: { id: string; lum: number } | null = null;
    for (const id of z.colorIds) {
      const hex = hexById.get(id);
      if (!hex) continue;
      const lum = luminance(hex);
      if (!best || lum > best.lum) best = { id, lum };
    }
    const pick = best?.id ?? z.defaultColorId ?? z.colorIds[0];
    if (pick) out[z.key] = pick;
  }
  return out;
}
