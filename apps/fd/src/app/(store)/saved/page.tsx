import type { Metadata } from "next";
import { SavedPage } from "@/features/wishlist/saved-page";

export const metadata: Metadata = { title: "Хадгалсан бараа" };

// The saved list lives in the browser, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page() {
  return <SavedPage />;
}
