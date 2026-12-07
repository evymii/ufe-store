import { Suspense } from "react";
import { ContentSectionPage } from "@/features/admin/content/content-pages";

// Client-gated admin screen (see admin/layout.tsx).
export const instant = false;

export default function Page({ params }: PageProps<"/admin/content/[section]">) {
  return (
    <Suspense fallback={<p className="type-body-s text-fg-secondary">Loading…</p>}>
      {params.then(({ section }) => (
        <ContentSectionPage section={section} />
      ))}
    </Suspense>
  );
}
