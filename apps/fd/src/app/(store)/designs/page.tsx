import type { Metadata } from "next";
import { GalleryPage } from "@/features/gallery/gallery-page";

export const metadata: Metadata = { title: "Загварын галерей" };

// Approved designs load client-side from the API.
export const instant = false;

export default function Page() {
  return <GalleryPage />;
}
