"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Boxes,
  FileClock,
  FolderTree,
  Gauge,
  LayoutTemplate,
  GalleryHorizontalEnd,
  Image as ImageIcon,
  LogOut,
  Package,
  Palette,
  Plus,
  Shapes,
  ShoppingCart,
  Store,
  Type,
  Users,
  Warehouse,
  type LucideIcon,
  Settings,
  BarChart3,
} from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/endpoints";
import { isAdmin, useLogout, useSession } from "@/hooks/use-session";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Shows the number of orders waiting for staff (new, unpaid). */
  badge?: "awaitingPayment";
}

/** Grouped the way staff work: sell → build the catalogue → the shared library → records. */
const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Store",
    items: [
      { href: routes.admin(), label: "Dashboard", icon: Gauge, exact: true },
      { href: "/admin/orders", label: "Orders", icon: ShoppingCart, badge: "awaitingPayment" },
      { href: routes.adminReports(), label: "Reports", icon: BarChart3 },
      { href: routes.adminProducts(), label: "Products", icon: Package },
      { href: "/admin/inventory", label: "Inventory", icon: Warehouse },
      { href: routes.adminContent(), label: "Content", icon: LayoutTemplate },
      { href: routes.adminDesigns(), label: "Designs", icon: GalleryHorizontalEnd },
    ],
  },
  {
    title: "Design library",
    items: [
      { href: routes.adminModels(), label: "3D models", icon: Boxes },
      { href: "/admin/logos", label: "Logos", icon: ImageIcon },
      { href: "/admin/fonts", label: "Fonts", icon: Type },
      { href: "/admin/colors", label: "Colours", icon: Palette },
      { href: "/admin/categories", label: "Categories", icon: FolderTree },
      { href: "/admin/customization", label: "Customisation", icon: Shapes },
    ],
  },
  {
    title: "Records",
    items: [
      { href: "/admin/customers", label: "Customers", icon: Users },
      { href: "/admin/audit", label: "Audit log", icon: FileClock },
      { href: routes.adminSettings(), label: "Settings", icon: Settings },
    ],
  },
];
const FLAT = NAV.flatMap((g) => g.items);

const isActive = (pathname: string, n: NavItem) =>
  n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(`${n.href}/`);

/**
 * Client-side gate for the admin UI. The API independently enforces ADMIN/SUPER_ADMIN on every
 * /api/admin route — this only avoids rendering screens a user cannot use.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const logout = useLogout();
  const isLoginPage = pathname === routes.adminLogin();
  const allowed = isAdmin(session.data);

  // Anyone who is not a signed-in admin is sent to the staff sign-in (not the customer one).
  useEffect(() => {
    if (isLoginPage || session.isLoading || session.data === undefined) return;
    if (!allowed) router.replace(routes.adminLogin(pathname));
  }, [isLoginPage, session.isLoading, session.data, allowed, router, pathname]);

  if (isLoginPage) return <>{children}</>;

  if (session.isLoading || session.data === undefined)
    return (
      <div className="type-body-s grid min-h-dvh place-items-center text-fg-secondary">
        Checking access…
      </div>
    );
  if (!session.data || !allowed) return null;

  const signOut = () =>
    logout.mutate(undefined, { onSuccess: () => router.replace(routes.adminLogin()) });

  return (
    <div className="flex min-h-dvh bg-canvas">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <Link href={routes.admin()} className="flex h-16 items-center gap-2 px-5">
          <Logo className="h-4" />
          <span className="type-label-s rounded-full bg-inverse px-2 py-0.5 text-fg-inverse">
            Admin
          </span>
        </Link>
        <div className="px-3 pb-2">
          <Link
            href={routes.adminNewProduct()}
            className={cn(buttonVariants({ size: "sm" }), "w-full")}
          >
            <Plus /> New product
          </Link>
        </div>
        <nav aria-label="Admin" className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
          {NAV.map((group) => (
            <div key={group.title}>
              <p className="type-label-s mb-1.5 px-3 text-fg-tertiary">{group.title}</p>
              <ul className="space-y-0.5">
                {group.items.map((n) => {
                  const active = isActive(pathname, n);
                  return (
                    <li key={n.href}>
                      <Link
                        href={n.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "type-label-m flex h-9 items-center gap-2.5 rounded-md px-3 transition-colors",
                          active
                            ? "bg-brand-tint text-fg-brand"
                            : "text-fg-secondary hover:bg-canvas hover:text-fg",
                        )}
                      >
                        <n.icon className="size-4" />
                        {n.label}
                        {n.badge && <NavBadge />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-1 border-t border-line p-3">
          <p className="truncate px-3 pb-1 text-xs text-fg-tertiary">{session.data.email}</p>
          <Link
            href={routes.home()}
            className="type-label-m flex h-8 items-center gap-2 rounded-md px-3 text-fg-secondary hover:bg-canvas hover:text-fg"
          >
            <Store className="size-4" /> View store
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="type-label-m flex h-8 w-full items-center gap-2 rounded-md px-3 text-fg-secondary hover:bg-canvas hover:text-fg"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-20 border-b border-line bg-surface md:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Logo className="h-4.5" />
            <Link
              href={routes.adminNewProduct()}
              className={buttonVariants({ size: "sm" })}
              aria-label="New product"
            >
              <Plus /> New
            </Link>
          </div>
          <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-2 pb-2">
            {FLAT.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "type-label-m h-8 shrink-0 rounded-full px-3 leading-8",
                  isActive(pathname, n) ? "bg-inverse text-fg-inverse" : "text-fg-secondary",
                )}
              >
                {n.label}
                {n.badge && <NavBadge />}
              </Link>
            ))}
            <button
              type="button"
              className="type-label-m h-8 shrink-0 rounded-full px-3 text-fg-secondary"
              onClick={signOut}
            >
              Sign out
            </button>
          </nav>
        </div>
        <main className="mx-auto max-w-7xl p-4 sm:p-8">{children}</main>
      </div>
    </div>
  );
}

/** New orders waiting for payment confirmation; refreshed every minute while staff work. */
function NavBadge() {
  const q = useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: adminApi.dashboard,
    refetchInterval: 60_000,
  });
  const n = q.data?.orders.awaitingPayment ?? 0;
  if (!n) return null;
  return (
    <span
      className="type-label-s ml-auto inline-grid min-w-5 place-items-center rounded-full bg-brand px-1.5 text-fg-inverse"
      aria-label={`${n} awaiting payment`}
    >
      {n}
    </span>
  );
}
