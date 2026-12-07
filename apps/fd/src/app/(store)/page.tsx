import { Suspense } from "react";
import { HomePage } from "@/features/home/home-page";
import { getHomeContent } from "@/features/home/home-content";

// Section content (Admin › Content) comes from the API at request time, so Home streams inside
// Suspense; product data still loads client-side.
export const instant = false;

async function Home() {
  return <HomePage content={await getHomeContent()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<div aria-hidden className="h-165 bg-hero max-lg:h-135 lg:h-190" />}>
      <Home />
    </Suspense>
  );
}
