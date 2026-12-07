"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, House, LayoutGrid, ShoppingBag, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { useSession } from "@/hooks/use-session";
import { useCartCount } from "@/features/cart/cart-store";
import { SearchButton } from "@/features/search/search-dialog";
import { useSavedCount } from "@/features/wishlist/wishlist-store";
import { Logo } from "./logo";
import { activeNavKey, storeNav } from "./store-nav";

const iconLink =
  "relative grid size-11 place-items-center rounded-full text-fg transition-colors hover:bg-canvas aria-[current=page]:text-fg-brand";

/** Count on an icon's top-right corner (saved products, cart pieces); nothing at zero. */
function IconBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "type-label-s absolute top-1 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-brand px-1 text-fg-inverse tabular-nums ring-2 ring-page",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Figma "Header/Desktop" (72px) and "Header/Mobile" (56px). Phones navigate with the tab bar. */
export function SiteHeader() {
  const pathname = usePathname();
  const { data: user } = useSession();
  const cartCount = useCartCount();
  const savedCount = useSavedCount();
  const activeKey = activeNavKey(pathname);
  const current = (path: string) => (pathname === path ? "page" : undefined);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-page">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-6 px-4 lg:h-18 lg:px-20">
        <Link href={routes.home()} aria-label={t.brand.home}>
          <Logo className="h-4.5" />
        </Link>

        <nav aria-label={t.nav.main} className="hidden items-center gap-8 lg:flex">
          {storeNav.map((n) => (
            <Link
              key={n.key}
              href={n.href}
              aria-current={activeKey === n.key ? "page" : undefined}
              className="type-label-m text-fg transition-colors hover:text-fg-brand aria-[current=page]:text-fg-brand"
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 lg:gap-2">
          <SearchButton className={iconLink} />
          <Link
            href={routes.saved()}
            aria-label={t.nav.saved(savedCount)}
            aria-current={current(routes.saved())}
            className={iconLink}
          >
            <Heart className="size-5.5" />
            <IconBadge count={savedCount} />
          </Link>
          <Link
            href={user ? routes.account() : routes.signIn()}
            aria-label={user ? t.nav.account : t.nav.signIn}
            aria-current={current(routes.account())}
            className={cn(iconLink, "hidden lg:grid")}
          >
            <User className="size-5.5" />
          </Link>
          <Link
            href={routes.cart()}
            aria-label={t.nav.cart(cartCount)}
            aria-current={current(routes.cart())}
            className={cn(iconLink, "hidden lg:grid")}
          >
            <ShoppingBag className="size-5.5" />
            <IconBadge count={cartCount} />
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Figma "Tab bar/Mobile": fixed to the bottom on phones, replaces the hamburger menu. */
export function MobileTabBar() {
  const pathname = usePathname();
  const { data: user } = useSession();
  const cartCount = useCartCount();
  const tabs = [
    {
      key: "home",
      href: routes.home(),
      label: t.nav.tabs.home,
      icon: House,
      active: pathname === "/",
    },
    {
      key: "shop",
      href: routes.shop(),
      label: t.nav.tabs.shop,
      icon: LayoutGrid,
      active: pathname.startsWith("/shop") || pathname.startsWith("/products"),
    },
    {
      key: "cart",
      href: routes.cart(),
      label: t.nav.tabs.cart,
      icon: ShoppingBag,
      active: pathname.startsWith("/cart") || pathname.startsWith("/checkout"),
      badge: cartCount,
      ariaLabel: t.nav.cart(cartCount),
    },
    {
      key: "account",
      href: user ? routes.account() : routes.signIn(),
      label: t.nav.tabs.account,
      icon: User,
      active: pathname.startsWith("/account") || pathname === "/login" || pathname === "/register",
    },
  ];
  return (
    <nav
      aria-label={t.nav.main}
      className="fixed inset-x-0 bottom-0 z-40 flex justify-between border-t border-line bg-surface px-3 pt-1 pb-[max(env(safe-area-inset-bottom),--spacing(1.5))] md:hidden"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-label={tab.ariaLabel}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "type-label-s relative flex h-11 w-18 flex-col items-center justify-center gap-0.5",
            tab.active ? "text-fg-brand" : "text-fg-secondary",
          )}
        >
          <span className="relative">
            <tab.icon className="size-5" aria-hidden />
            <IconBadge count={tab.badge ?? 0} className="-top-1.5 -right-2.5 ring-surface" />
          </span>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** Figma "Footer", reduced: logo, address and phone, and the developer credit. */
export function SiteFooter() {
  return (
    <footer className="mt-auto bg-page">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-10 px-4 pt-16 pb-6 max-lg:gap-6 max-lg:pt-8 lg:px-20">
        <div className="flex flex-col gap-8 max-lg:gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="self-start">
            <Logo className="h-4.5" />
          </div>
          <div className="flex flex-col gap-8 max-sm:gap-4 sm:flex-row sm:gap-16">
            <address id="contact" className="flex flex-col gap-2 not-italic">
              <h2 className="type-label-s text-fg-tertiary">{t.footer.address}</h2>
              {t.footer.addressLines.map((line) => (
                <span key={line} className="type-body-s text-fg">
                  {line}
                </span>
              ))}
            </address>
            <div className="flex flex-col gap-2">
              <h2 className="type-label-s text-fg-tertiary">{t.footer.phone}</h2>
              {t.footer.phones.map((p) => (
                <a
                  key={p.tel}
                  href={`tel:${p.tel}`}
                  className="type-body-s text-fg hover:text-fg-brand"
                >
                  {p.label}
                </a>
              ))}
            </div>
          </div>
        </div>
        <p className="type-label-s text-center text-fg-brand/3">{t.footer.credit}</p>
      </div>
    </footer>
  );
}

/** Static shell shown while the header streams in. */
export function SiteHeaderFallback() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-page">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center px-4 lg:h-18 lg:px-20">
        <Logo className="h-4.5" />
      </div>
    </header>
  );
}
