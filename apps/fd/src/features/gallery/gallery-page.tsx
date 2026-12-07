"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Shirt } from "lucide-react";
import type { PublicDesignDto } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { galleryApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";

const G = t.gallery;

/** Загварын галерей: designs customers chose to share, shown once staff approved them. */
export function GalleryPage() {
  const q = useQuery({ queryKey: ["gallery", "designs"], queryFn: galleryApi.designs });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 max-lg:py-5 sm:px-6">
      <header className="mb-8 max-w-2xl space-y-2 max-lg:mb-4 max-lg:space-y-1">
        <h1 className="type-display-m">{G.title}</h1>
        <p className="type-body-m text-fg-secondary">{G.lead}</p>
        {q.data && <p className="type-body-s text-fg-tertiary">{G.count(q.data.length)}</p>}
      </header>

      {q.isError ? (
        <div className="space-y-3">
          <p className="type-body-m text-fg-secondary">{G.error}</p>
          <Button variant="outline" onClick={() => void q.refetch()}>
            {G.retry}
          </Button>
        </div>
      ) : q.isPending ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 max-lg:gap-x-3 max-lg:gap-y-5 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="space-y-3">
              <Skeleton className="aspect-square rounded-lg" />
              <Skeleton className="h-5 w-2/3" />
            </li>
          ))}
        </ul>
      ) : q.data.length === 0 ? (
        <div className="space-y-4 rounded-2xl bg-canvas p-10 text-center">
          <p className="type-body-m text-fg-secondary">{G.empty}</p>
          <Link href={routes.studio()} className={buttonVariants()}>
            {G.emptyCta}
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 max-lg:gap-x-3 max-lg:gap-y-5 md:grid-cols-3 lg:grid-cols-4">
          {q.data.map((d) => (
            <DesignCard key={d.id} design={d} />
          ))}
        </ul>
      )}
    </div>
  );
}

function DesignCard({ design }: { design: PublicDesignDto }) {
  return (
    <li className="flex flex-col gap-3">
      <div className="aspect-square overflow-hidden rounded-lg bg-canvas">
        {design.previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote preview, sized by CSS
          <img
            src={design.previewUrl}
            alt={design.name}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center" aria-hidden>
            <Shirt className="size-16 stroke-1 text-line-strong" />
          </div>
        )}
      </div>
      <div className="min-w-0 space-y-0.5">
        <p className="type-label-l truncate">{design.name}</p>
        <p className="type-body-s truncate text-fg-secondary">
          {design.product.name}
          {design.author ? ` · ${G.by(design.author)}` : ""}
        </p>
        <Link
          href={routes.editor(design.product.slug, { from: design.id })}
          className="type-body-s text-fg-brand underline-offset-4 hover:underline"
        >
          {G.startFrom}
        </Link>
      </div>
    </li>
  );
}
