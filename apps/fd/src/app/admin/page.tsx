import { DashboardPage } from "@/features/admin/dashboard-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <DashboardPage />;
}
