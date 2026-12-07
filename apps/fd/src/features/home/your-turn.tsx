"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { formatMoney, type HomeSectionDto, type StudioGarmentDto } from "@ums/shared";
import { buttonVariants } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { Swatches } from "@/components/ui/swatch";
import { routes } from "@/lib/routes";
import { storeApi } from "@/lib/api/endpoints";
import { t } from "@/i18n";
import {
  defaultGarmentColorId,
  garmentColorOptions,
  zoneColorsFor,
} from "@/features/products/garment-colors";
import { StudioLink, studioGarmentProps } from "@/features/studio-transition/studio-transition";
import { LazyGarment } from "./lazy-garment";
import { useReveal } from "./motion";

/**
 * Figma "Your turn · interactive 3D picker": pick one of the studio's garments (every published
 * 3D model, with or without a product) and its body colour, see it live in 3D, then carry both
 * into the editor.
 */
export function YourTurn({
  content,
  garments,
  loading,
}: {
  content: HomeSectionDto<"yourTurn">;
  garments: StudioGarmentDto[];
  loading: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  const [slug, setSlug] = useState<string | null>(null);
  const [colorBySlug, setColorBySlug] = useState<Record<string, string>>({});
  const active = garments.find((g) => g.slug === slug) ?? garments[0] ?? null;

  const config = useQuery({
    queryKey: ["configuration", active?.slug],
    queryFn: () => storeApi.configuration(active!.slug),
    enabled: !!active,
    staleTime: 5 * 60_000,
  });
  const cfg = config.data?.productSlug === active?.slug ? config.data : undefined;
  const options = useMemo(() => (cfg ? garmentColorOptions(cfg) : []), [cfg]);
  const colorId = active && cfg ? (colorBySlug[active.slug] ?? defaultGarmentColorId(cfg)) : null;
  const colorName = options.find((c) => c.id === colorId)?.name;
  const zoneColors = useMemo(() => (cfg ? zoneColorsFor(cfg, colorId) : undefined), [cfg, colorId]);
  // Only carry the colour into the studio when it differs from the default.
  const studioColor = cfg && colorId !== defaultGarmentColorId(cfg) ? colorId : null;
  const studioHref = active
    ? routes.editor(active.slug, { color: studioColor ?? undefined })
    : routes.shop();

  const picker = (
    <div data-reveal className="flex w-full flex-col gap-5 rounded-xl bg-surface p-6">
      <p className="type-label-s text-fg-tertiary">{t.home.yourTurn.garment}</p>
      {loading ? (
        <div className="h-10 w-48 animate-pulse rounded-full bg-canvas" />
      ) : (
        <ChipGroup
          label={t.home.yourTurn.garment}
          options={garments.map((g) => ({ value: g.slug, label: g.name }))}
          value={active?.slug ?? null}
          onChange={setSlug}
        />
      )}
      {options.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="type-label-s text-fg-tertiary">{t.home.yourTurn.bodyColour}</p>
            <p className="type-label-m text-fg">{colorName}</p>
          </div>
          <Swatches
            label={t.home.yourTurn.bodyColour}
            colors={options}
            value={colorId}
            onChange={(id) => active && setColorBySlug((m) => ({ ...m, [active.slug]: id }))}
          />
        </>
      )}
      <div className="h-px bg-line" />
      {active && (
        <div className="flex items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="type-heading-s truncate text-fg">{active.name}</p>
            <p className="type-body-s text-fg-secondary">
              {active.product ? t.home.yourTurn.orderable : t.home.yourTurn.designOnly}
            </p>
          </div>
          {active.product && (
            <p className="type-heading-m shrink-0 text-fg tabular-nums">
              {formatMoney(active.product.basePrice, active.product.currency)}
            </p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <section id="studio" ref={root} className="scroll-mt-18 bg-canvas">
      <div className="mx-auto flex max-w-screen-2xl flex-col gap-6 px-4 py-12 lg:grid lg:min-h-180 lg:grid-rows-[auto_auto_1fr] lg:grid-cols-[--spacing(85)_1fr_--spacing(85)] lg:gap-x-10 lg:gap-y-2 lg:px-20 lg:py-8">
        {content.eyebrow && (
          <p className="type-label-s text-fg-secondary lg:col-span-3">{content.eyebrow}</p>
        )}
        <h2 className="type-display-m text-center text-fg lg:col-span-3 lg:type-display-xl">
          {content.title}
        </h2>

        <div
          {...studioGarmentProps}
          className="relative h-100 lg:col-start-2 lg:row-start-3 lg:h-130"
        >
          {config.isError ? (
            <p className="type-body-s grid size-full place-items-center text-center text-fg-secondary">
              {t.home.yourTurn.previewFailed}
            </p>
          ) : (
            <LazyGarment config={cfg} zoneColors={zoneColors} />
          )}
          {cfg && (
            <span className="type-label-m pointer-events-none absolute bottom-0 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-surface py-2 pr-4 pl-3 whitespace-nowrap text-fg-secondary">
              <RotateCcw className="size-4" /> {t.home.yourTurn.rotateHint}
            </span>
          )}
        </div>

        <div className="lg:col-start-3 lg:row-start-3 lg:self-center">{picker}</div>

        <div
          data-reveal
          className="flex flex-col gap-6 lg:col-start-1 lg:row-start-3 lg:self-end lg:pb-16"
        >
          <p className="type-body-l text-fg-secondary">{content.body}</p>
          <div className="flex flex-col items-start gap-3">
            <StudioLink href={studioHref} className={buttonVariants({ size: "lg" })}>
              {t.common.startDesign}
            </StudioLink>
            <Link href={routes.shop()} className={buttonVariants({ size: "lg", variant: "ghost" })}>
              {t.common.browseReady}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
