import { ContentOverviewPage } from "@/features/admin/content/content-pages";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <ContentOverviewPage />;
}
