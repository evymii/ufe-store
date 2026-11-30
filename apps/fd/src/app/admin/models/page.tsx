import { ModelsPage } from "@/features/admin/models-page";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page() {
  return <ModelsPage />;
}
