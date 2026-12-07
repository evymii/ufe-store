import type { Metadata } from "next";
import { StudioPage } from "@/features/studio/studio-page";

export const metadata: Metadata = { title: "Загвар бүтээх" };

// Garments load client-side from the API, so there is nothing to render ahead.
export const instant = false;

export default function Page() {
  return <StudioPage />;
}
