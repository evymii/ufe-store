"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Shirt } from "lucide-react";
import type { AdminDesignReviewDto, DesignSharing } from "@ums/shared";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader, useAdminMutation } from "./common";

const TABS: { value: Exclude<DesignSharing, "PRIVATE">; label: string; empty: string }[] = [
  { value: "PENDING", label: "Waiting for review", empty: "No designs waiting for review." },
  { value: "PUBLIC", label: "In the gallery", empty: "No designs in the gallery yet." },
  { value: "REJECTED", label: "Rejected", empty: "No rejected designs." },
];

/**
 * Admin › Designs: customers' share requests. Approving puts the reviewed version in the public
 * gallery (/designs); rejecting keeps it (or takes it) out. Both are audit-logged.
 */
export function DesignsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("PENDING");
  const q = useQuery({
    queryKey: ["admin", "designs", tab],
    queryFn: () => adminApi.designReviews(tab),
  });
  const current = TABS.find((x) => x.value === tab)!;

  return (
    <>
      <PageHeader
        title="Designs"
        description="Customers' designs shared to the public gallery. Check the picture and the text before approving."
      />
      <div role="tablist" aria-label="Design status" className="mb-4 flex gap-1">
        {TABS.map((x) => (
          <button
            key={x.value}
            type="button"
            role="tab"
            aria-selected={tab === x.value}
            onClick={() => setTab(x.value)}
            className={cn(
              "type-label-m h-8 rounded-full px-3",
              tab === x.value ? "bg-inverse text-fg-inverse" : "text-fg-secondary hover:bg-canvas",
            )}
          >
            {x.label}
          </button>
        ))}
      </div>
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.isPending && <LoadingState />}
      {q.data?.length === 0 && <EmptyState>{current.empty}</EmptyState>}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {q.data?.map((d) => (
          <ReviewCard key={d.id} design={d} />
        ))}
      </ul>
    </>
  );
}

function ReviewCard({ design: d }: { design: AdminDesignReviewDto }) {
  const invalidate = [["admin", "designs"]];
  const approve = useAdminMutation(() => adminApi.approveDesign(d.id), {
    invalidate,
    success: `“${d.name}” is in the gallery`,
  });
  const reject = useAdminMutation(() => adminApi.rejectDesign(d.id), {
    invalidate,
    success: `“${d.name}” rejected`,
  });
  const busy = approve.isPending || reject.isPending;

  return (
    <li className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="aspect-square bg-canvas">
        {d.previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote preview, sized by CSS
          <img src={d.previewUrl} alt={d.name} className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center" aria-hidden>
            <Shirt className="size-16 stroke-1 text-line-strong" />
          </div>
        )}
      </div>
      <div className="space-y-3 p-4">
        <div>
          <p className="font-medium">{d.name}</p>
          <p className="text-xs text-fg-secondary">
            {d.product.name} · v{d.version} · {d.owner.name ?? d.owner.email} ({d.owner.email})
          </p>
          <p className="text-xs text-fg-tertiary">
            Requested {new Date(d.requestedAt).toLocaleString()}
          </p>
        </div>
        <dl className="space-y-1 text-xs">
          <div>
            <dt className="inline text-fg-secondary">Text: </dt>
            <dd className="inline">
              {d.texts.length ? d.texts.map((x) => `“${x}”`).join(", ") : "none"}
            </dd>
          </div>
          <div>
            <dt className="inline text-fg-secondary">Logos: </dt>
            <dd className="inline">{d.logos.length ? d.logos.join(", ") : "none"}</dd>
          </div>
        </dl>
        <div className="flex gap-2">
          {d.sharing === "PENDING" && (
            <Button size="sm" disabled={busy} onClick={() => approve.mutate(undefined)}>
              Approve
            </Button>
          )}
          {d.sharing !== "REJECTED" && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => reject.mutate(undefined)}
            >
              {d.sharing === "PUBLIC" ? "Remove from gallery" : "Reject"}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
