import { Suspense } from "react";
import {
  MobileTabBar,
  SiteFooter,
  SiteHeader,
  SiteHeaderFallback,
} from "@/components/layout/site-header";
import { getStoreNav } from "@/components/layout/store-nav";

// Nav comes from the API at request time, so the header streams inside Suspense.
async function Header() {
  return <SiteHeader nav={await getStoreNav()} />;
}

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<SiteHeaderFallback />}>
        <Header />
      </Suspense>
      <main className="flex-1">{children}</main>
      <SiteFooter />
      {/* Room for the fixed phone tab bar so it never covers the footer. */}
      <div aria-hidden className="h-20 md:hidden" />
      <Suspense>
        <MobileTabBar />
      </Suspense>
    </>
  );
}
