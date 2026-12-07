import { cache } from "react";
import type { CategoryDto } from "@ums/shared";
import { storeApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";

export interface NavLink {
  key: string;
  href: string;
  label: string;
}

const MAX_CATEGORY_LINKS = 4;

/**
 * Shop links for the header and footer: "Shop all", published categories (admin-managed) and
 * the design gallery.
 * Built on the server per request and passed down as props, so the server HTML and the first
 * client render are identical (no hydration mismatch) and the links are crawlable.
 * `cache` dedupes the API call between header and footer within one request.
 */
export const getStoreNav = cache(async (): Promise<NavLink[]> => {
  let categories: CategoryDto[] = [];
  try {
    categories = await storeApi.categories();
  } catch (err) {
    // The page must still render if the API is briefly unavailable; only "Shop all" is lost.
    console.error("Store nav: could not load categories", err);
  }
  return [
    { key: "all", href: routes.shop(), label: t.common.allProducts },
    ...categories.slice(0, MAX_CATEGORY_LINKS).map((c) => ({
      key: c.slug,
      href: routes.shop({ category: c.slug }),
      label: c.name,
    })),
    { key: "gallery", href: routes.gallery(), label: t.nav.gallery },
  ];
});
