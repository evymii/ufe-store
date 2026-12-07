import { ReportsPage } from "@/features/admin/reports-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <ReportsPage />;
}
