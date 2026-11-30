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
