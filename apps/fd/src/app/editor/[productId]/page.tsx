import { Suspense } from "react";
import type { Metadata } from "next";
import { EditorPage } from "@/features/editor/editor-page";

export const metadata: Metadata = { title: "Design studio" };

// Data loads client-side from the API, so there is no server-rendered content to make instant.
export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/editor/[productId]">) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center text-sm text-neutral-500">
          Opening design studio…
        </div>
      }
    >
      {Promise.all([params, searchParams]).then(([{ productId }, sp]) => (
        <EditorPage
          productKey={productId}
          designId={typeof sp.design === "string" ? sp.design : null}
          fromDesignId={typeof sp.from === "string" ? sp.from : null}
          initialColorId={typeof sp.color === "string" ? sp.color : null}
        />
      ))}
    </Suspense>
  );
}
