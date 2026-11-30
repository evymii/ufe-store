import { Suspense } from "react";
import { SiteFooter, SiteHeader, SiteHeaderFallback } from "@/components/layout/site-header";
import { getStoreNav } from "@/components/layout/store-nav";

// Nav comes from the API at request time, so header and footer stream inside Suspense.
async function Header() {
  return <SiteHeader nav={await getStoreNav()} />;
}

async function Footer() {
  return <SiteFooter nav={await getStoreNav()} />;
}

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<SiteHeaderFallback />}>
        <Header />
      </Suspense>
      <main className="flex-1">{children}</main>
      <Suspense>
        <Footer />
      </Suspense>
    </>
  );
}
