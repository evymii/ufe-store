"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { storeApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

export const studioGarmentsQuery = {
  queryKey: ["studio", "garments"],
  queryFn: storeApi.studioGarments,
  staleTime: 5 * 60_000,
} as const;

/**
 * Picks the garment to design on without leaving the editor: every studio garment (products
 * with a 3D setup and models without one). Choosing one opens it; each garment keeps its own
 * draft on the device.
 */
export function GarmentSwitcher({ current, className }: { current: string; className?: string }) {
  const router = useRouter();
  const garments = useQuery(studioGarmentsQuery);
  const options = garments.data ?? [];
  if (options.length < 2) return null;
  return (
    <label className={cn("relative inline-flex min-w-0 max-w-48 shrink-0 items-center", className)}>
      <span className="sr-only">{t.editor.top.garment}</span>
      <select
        value={current}
        onChange={(e) => router.push(routes.editor(e.target.value))}
        className="type-label-m h-9 w-full appearance-none truncate rounded-full border border-line-strong bg-surface pr-8 pl-3.5 text-fg outline-none hover:border-fg focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        {options.map((g) => (
          <option key={g.slug} value={g.slug}>
            {g.name}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-2.5 size-4 text-fg-secondary"
      />
    </label>
  );
}
