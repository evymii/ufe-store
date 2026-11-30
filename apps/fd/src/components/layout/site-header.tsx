"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { LayoutDashboard, LogOut, Menu, PackageSearch, ShoppingBag, User } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { storeApi } from "@/lib/api/endpoints";
import { isAdmin, useLogout, useSession } from "@/hooks/use-session";
import { useCartCount } from "@/features/cart/cart-store";

/** Header nav = "Shop all" + published categories (admin-managed, never hardcoded). */
function useNav() {
  const categories = useQuery({ queryKey: ["categories"], queryFn: storeApi.categories });
  return [
    { key: "all", href: routes.shop(), label: "Shop all" },
    ...(categories.data ?? []).slice(0, 4).map((c) => ({
      key: c.slug,
      href: routes.shop({ category: c.slug }),
      label: c.name,
    })),
  ];
}

function Brand() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-neutral-900 text-[11px] font-bold text-white">
        NU
      </span>
      <span className="hidden sm:inline">Northbridge Store</span>
    </span>
  );
}

export function SiteHeader() {
  const { data: user, isLoading } = useSession();
  const logout = useLogout();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const cartCount = useCartCount();
  const nav = useNav();
  const [menuOpen, setMenuOpen] = useState(false);

  const activeKey = pathname === "/shop" ? (params.get("category") ?? "all") : null;
  const signOut = () => logout.mutate(undefined, { onSuccess: () => router.push(routes.home()) });

  return (
    <header className="sticky top-0 z-40 w-full border-b border-neutral-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href={routes.home()} aria-label="Northbridge Store home">
          <Brand />
        </Link>

        <nav
          aria-label="Main"
          className="hidden items-center gap-5 text-sm text-neutral-600 md:flex"
        >
          {nav.map((n) => (
            <Link
              key={n.key}
              href={n.href}
              aria-current={activeKey === n.key ? "page" : undefined}
              className={cn(
                "transition-colors hover:text-neutral-900",
                activeKey === n.key && "font-medium text-neutral-900",
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          {!isLoading && user && isAdmin(user) && (
            <Link
              href={routes.admin()}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "hidden md:inline-flex",
              )}
            >
              <LayoutDashboard /> Admin
            </Link>
          )}
          {!isLoading && (
            <Link
              href={user ? routes.account() : routes.signIn()}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "hidden md:inline-flex",
              )}
            >
              <User /> {user ? user.name : "Sign in"}
            </Link>
          )}
          {!isLoading && user && (
            <button
              type="button"
              aria-label="Sign out"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                "hidden md:inline-flex",
              )}
              onClick={signOut}
            >
              <LogOut />
            </button>
          )}
          <Link
            href={routes.cart()}
            aria-label={`Cart, ${cartCount} item${cartCount === 1 ? "" : "s"}`}
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative")}
          >
            <ShoppingBag />
            {cartCount > 0 && (
              <span className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-neutral-900 px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Link>
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "md:hidden")}
            onClick={() => setMenuOpen(true)}
          >
            <Menu />
          </button>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" className="w-[85vw] max-w-sm p-0">
          <SheetTitle className="border-b border-neutral-200 px-5 py-4">
            <Brand />
          </SheetTitle>
          <nav aria-label="Mobile" className="flex flex-col px-2">
            {nav.map((n) => (
              <Link
                key={n.key}
                href={n.href}
                onClick={() => setMenuOpen(false)}
                aria-current={activeKey === n.key ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-3 text-base hover:bg-neutral-100",
                  activeKey === n.key && "font-medium",
                )}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-1 border-t border-neutral-200 p-2 pb-6">
            <MenuRow href={routes.cart()} icon={ShoppingBag} onNavigate={() => setMenuOpen(false)}>
              Cart{cartCount > 0 ? ` (${cartCount})` : ""}
            </MenuRow>
            <MenuRow
              href="/#track-order"
              icon={PackageSearch}
              onNavigate={() => setMenuOpen(false)}
            >
              Track an order
            </MenuRow>
            {user && isAdmin(user) && (
              <MenuRow
                href={routes.admin()}
                icon={LayoutDashboard}
                onNavigate={() => setMenuOpen(false)}
              >
                Admin
              </MenuRow>
            )}
            <MenuRow
              href={user ? routes.account() : routes.signIn()}
              icon={User}
              onNavigate={() => setMenuOpen(false)}
            >
              {user ? `${user.name} · Account` : "Sign in"}
            </MenuRow>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  signOut();
                }}
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-neutral-600 hover:bg-neutral-100"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}

function MenuRow({
  href,
  icon: Icon,
  onNavigate,
  children,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  onNavigate: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-neutral-700 hover:bg-neutral-100"
    >
      <Icon className="size-4" /> {children}
    </Link>
  );
}

const FOOTER_COLUMNS = [
  {
    title: "Your order",
    links: [
      { key: "cart", href: routes.cart(), label: "Cart" },
      { key: "track", href: "/#track-order", label: "Track an order" },
      { key: "how", href: "/#how-it-works", label: "How customisation works" },
    ],
  },
  {
    title: "Account",
    links: [
      { key: "sign-in", href: routes.signIn(), label: "Sign in" },
      { key: "register", href: routes.register(), label: "Create an account" },
      { key: "designs", href: routes.account(), label: "Saved designs" },
    ],
  },
];

export function SiteFooter() {
  const columns = [{ title: "Shop", links: useNav() }, ...FOOTER_COLUMNS];
  return (
    <footer className="mt-auto border-t border-neutral-200 bg-neutral-50">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-xs space-y-3">
          <Brand />
          <p className="text-sm text-neutral-500">
            Official licensed merchandise. Every design uses only university-approved marks,
            typefaces and colours.
          </p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h2 className="text-xs font-medium tracking-[0.18em] text-neutral-400 uppercase">
              {col.title}
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {col.links.map((l) => (
                <li key={l.key}>
                  <Link href={l.href} className="text-neutral-600 hover:text-neutral-900">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-neutral-200">
        <p className="mx-auto max-w-7xl px-4 py-6 text-xs text-neutral-400 sm:px-6">
          © {new Date().getFullYear()} Northbridge University. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

/** Static shell shown while the session-aware header streams in. */
export function SiteHeaderFallback() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-neutral-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Brand />
      </div>
    </header>
  );
}
