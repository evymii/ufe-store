import { routes } from "@/lib/routes";
import { t } from "@/i18n";

export interface NavLink {
  key: "all" | "studio" | "gallery";
  href: string;
  label: string;
}

/**
 * The header's three destinations: the shop, the design studio and the design gallery.
 * Categories are filtered on the shop page itself, so the header stays short.
 */
export const storeNav: NavLink[] = [
  { key: "all", href: routes.shop(), label: t.common.allProducts },
  { key: "studio", href: routes.studio(), label: t.nav.studio },
  { key: "gallery", href: routes.gallery(), label: t.nav.gallery },
];

/** Which header link the current path belongs to. */
export function activeNavKey(pathname: string): NavLink["key"] | null {
  if (pathname === routes.shop() || pathname.startsWith(routes.product(""))) return "all";
  if (pathname === routes.studio()) return "studio";
  if (pathname === routes.gallery()) return "gallery";
  return null;
}
