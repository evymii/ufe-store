import { Suspense } from "react";
import {
  MobileTabBar,
  SiteFooter,
  SiteHeader,
  SiteHeaderFallback,
} from "@/components/layout/site-header";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<SiteHeaderFallback />}>
        <SiteHeader />
      </Suspense>
      <main className="flex-1">{children}</main>
      <SiteFooter />
      {/* Room for the fixed phone tab bar so it never covers the footer. */}
      <div
        aria-hidden
        className="h-[calc(3rem+max(env(safe-area-inset-bottom),0.375rem))] md:hidden"
      />
      <Suspense>
        <MobileTabBar />
      </Suspense>
    </>
  );
}
