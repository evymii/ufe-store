import { CategoriesPage } from "@/features/admin/categories-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <CategoriesPage />;
}
