"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Boxes,
  FileClock,
  FolderTree,
  Gauge,
  LogOut,
  ShoppingCart,
  Image as ImageIcon,
  Package,
  Palette,
  Shapes,
  Store,
  Type,
  Users,
  Warehouse,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isAdmin, useLogout, useSession } from "@/hooks/use-session";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: Gauge, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/customization", label: "Customisation", icon: Shapes },
  { href: "/admin/models", label: "3D models", icon: Boxes },
  { href: "/admin/logos", label: "Logos", icon: ImageIcon },
  { href: "/admin/fonts", label: "Fonts", icon: Type },
  { href: "/admin/colors", label: "Colours", icon: Palette },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/inventory", label: "Inventory", icon: Warehouse },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/audit", label: "Audit log", icon: FileClock },
];

/**
 * Client-side gate for the admin UI. The API independently enforces ADMIN/SUPER_ADMIN on every
 * /api/admin route — this only avoids rendering screens a user cannot use.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const logout = useLogout();
  const isLoginPage = pathname === "/admin/login";
  const allowed = isAdmin(session.data);

  // Anyone who is not a signed-in admin is sent to the staff sign-in (not the customer one).
  useEffect(() => {
    if (isLoginPage || session.isLoading || session.data === undefined) return;
    if (!allowed) router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
  }, [isLoginPage, session.isLoading, session.data, allowed, router, pathname]);

  if (isLoginPage) return <>{children}</>;

  if (session.isLoading || session.data === undefined)
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-neutral-500">
        Checking access…
      </div>
    );
  if (!session.data || !allowed) return null;

  return (
    <div className="flex min-h-dvh bg-neutral-50">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-white md:flex">
        <div className="flex h-14 items-center gap-2 border-b px-4 font-semibold">
          <span className="grid size-7 place-items-center rounded-full bg-neutral-900 text-[10px] font-bold text-white">
            NU
          </span>
          Admin
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {NAV.map((n) => {
            const active = n.exact ? pathname === n.href : pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition",
                  active ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100",
                )}
              >
                <n.icon className="size-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t p-3 text-xs text-neutral-500">
          <p className="truncate">{session.data.email}</p>
          <Link href="/" className="mt-2 flex items-center gap-1.5 hover:text-neutral-900">
            <Store className="size-3.5" /> View store
          </Link>
          <button
            type="button"
            className="mt-2 flex items-center gap-1.5 hover:text-neutral-900"
            onClick={() =>
              logout.mutate(undefined, { onSuccess: () => router.replace("/admin/login") })
            }
          >
            <LogOut className="size-3.5" /> Sign out
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex gap-1 overflow-x-auto border-b bg-white p-2 md:hidden">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "shrink-0 rounded-md px-3 py-1.5 text-xs",
                (n.exact ? pathname === n.href : pathname.startsWith(n.href))
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-600",
              )}
            >
              {n.label}
            </Link>
          ))}
          <button
            type="button"
            className="shrink-0 rounded-md px-3 py-1.5 text-xs text-neutral-600"
            onClick={() =>
              logout.mutate(undefined, { onSuccess: () => router.replace("/admin/login") })
            }
          >
            Sign out
          </button>
        </div>
        <main className="mx-auto max-w-6xl p-4 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
