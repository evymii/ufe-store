"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Globe, Heart, House, LayoutGrid, Search, ShoppingBag, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { flags } from "@/lib/flags";
import { t } from "@/i18n";
import { useSession } from "@/hooks/use-session";
import { useCartCount } from "@/features/cart/cart-store";
import { Logo } from "./logo";
import type { NavLink } from "./store-nav";

const iconLink =
  "grid size-11 place-items-center rounded-full text-fg transition-colors hover:bg-canvas";

function CartCount({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="type-label-s grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-fg-inverse tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function LanguageBadge({ withIcon }: { withIcon?: boolean }) {
  // One language today; becomes a switcher when English lands (see src/i18n/index.ts).
  return (
    <span
      className="type-label-m inline-flex items-center gap-1 text-fg-secondary"
      aria-label={t.nav.language}
    >
      {withIcon && <Globe className="size-4.5" aria-hidden />}
      {t.nav.languageShort}
    </span>
  );
}

/** Figma "Header/Desktop" (72px) and "Header/Mobile" (56px). Phones navigate with the tab bar. */
export function SiteHeader({ nav }: { nav: NavLink[] }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const { data: user } = useSession();
  const cartCount = useCartCount();
  const activeKey = pathname === "/shop" ? (params.get("category") ?? "all") : null;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-page">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-6 px-4 lg:h-18 lg:px-20">
        <Link href={routes.home()} aria-label={t.brand.home}>
          <Logo />
        </Link>

        <nav aria-label={t.nav.main} className="hidden items-center gap-8 lg:flex">
          {nav.map((n) => (
            <Link
              key={n.key}
              href={n.href}
              aria-current={activeKey === n.key ? "page" : undefined}
              className="type-label-m text-fg transition-colors hover:text-fg-brand aria-[current=page]:text-fg-brand"
            >
              {n.label}
            </Link>
          ))}
          <Link href={routes.studio()} className="type-label-m text-fg-brand hover:underline">
            {t.nav.studio}
          </Link>
        </nav>

        <div className="flex items-center gap-1 lg:gap-2">
          <span className="mr-2 lg:hidden">
            <LanguageBadge />
          </span>
          <Link href={routes.shop()} aria-label={t.nav.search} className={iconLink}>
            <Search className="size-5.5" />
          </Link>
          <span className="mx-2 hidden lg:inline-flex">
            <LanguageBadge withIcon />
          </span>
          {flags.wishlist && (
            <Link href={routes.shop()} aria-label={t.nav.wishlist} className={iconLink}>
              <Heart className="size-5.5" />
            </Link>
          )}
          <Link
            href={user ? routes.account() : routes.signIn()}
            aria-label={user ? t.nav.account : t.nav.signIn}
            className={cn(iconLink, "hidden lg:grid")}
          >
            <User className="size-5.5" />
          </Link>
          <Link
            href={routes.cart()}
            aria-label={t.nav.cart(cartCount)}
            className="hidden h-11 items-center gap-1.5 rounded-full px-2 text-fg transition-colors hover:bg-canvas lg:inline-flex"
          >
            <ShoppingBag className="size-5.5" />
            <CartCount count={cartCount} />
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
      className="fixed inset-x-0 bottom-0 z-40 flex justify-between border-t border-line bg-surface px-4 pt-2 pb-[max(env(safe-area-inset-bottom),--spacing(6))] md:hidden"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "type-label-s relative flex h-12 w-20 flex-col items-center justify-center gap-1",
            tab.active ? "text-fg-brand" : "text-fg-secondary",
          )}
        >
          <tab.icon className="size-6" aria-hidden />
          {tab.label}
          {!!tab.badge && (
            <span className="absolute top-0 right-4">
              <CartCount count={tab.badge} />
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** Footer row items without a page yet render as text, never as dead links. */
function FooterItem({ href, children }: { href?: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className="type-body-s text-fg hover:text-fg-brand">
      {children}
    </Link>
  ) : (
    <span className="type-body-s text-fg">{children}</span>
  );
}

/** Figma "Footer". */
export function SiteFooter({ nav }: { nav: NavLink[] }) {
  const help: { label: string; href?: string }[] = [
    { label: t.footer.trackOrder, href: routes.trackOrder() },
    { label: t.footer.sizeGuide },
    { label: t.footer.shipping },
    { label: t.footer.faq },
  ];
  return (
    <footer className="mt-auto bg-page">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-10 px-4 pt-16 pb-10 lg:px-20">
        <div className="flex flex-col gap-10 lg:flex-row lg:gap-16">
          <div className="flex flex-1 flex-col gap-4">
            <Logo />
            <p className="type-body-s max-w-75 text-fg-secondary">{t.brand.tagline}</p>
          </div>
          <div className="grid grid-cols-2 gap-10 lg:flex lg:gap-16">
            <div className="flex flex-col gap-3">
              <h2 className="type-label-s text-fg-tertiary">{t.footer.shop}</h2>
              {nav.map((n) => (
                <FooterItem key={n.key} href={n.href}>
                  {n.label}
                </FooterItem>
              ))}
            </div>
            <div className="flex flex-col gap-3">
              <h2 className="type-label-s text-fg-tertiary">{t.footer.help}</h2>
              {help.map((h) => (
                <FooterItem key={h.label} href={h.href}>
                  {h.label}
                </FooterItem>
              ))}
            </div>
            <address id="contact" className="col-span-2 flex flex-col gap-3 not-italic lg:w-75">
              <h2 className="type-label-s text-fg-tertiary">{t.footer.address}</h2>
              {t.footer.addressLines.map((line) => (
                <span key={line} className="type-body-s text-fg">
                  {line}
                </span>
              ))}
            </address>
          </div>
        </div>
        <div className="h-px bg-line" />
        <div className="type-body-s flex flex-col gap-2 text-fg-tertiary sm:flex-row sm:justify-between">
          <p>{t.footer.copyright(new Date().getFullYear())}</p>
          <p>
            {t.footer.privacy} · {t.footer.terms} · Facebook · Instagram
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Static shell shown while the header streams in. */
export function SiteHeaderFallback() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-page">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center px-4 lg:h-18 lg:px-20">
        <Logo />
      </div>
    </header>
  );
}
