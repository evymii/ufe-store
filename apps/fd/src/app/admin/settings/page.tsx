import { SettingsPage } from "@/features/admin/settings-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <SettingsPage />;
}
