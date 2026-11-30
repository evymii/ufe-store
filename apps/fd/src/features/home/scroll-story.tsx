"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Download, ShieldCheck, X } from "lucide-react";
import type { ProductConfiguration } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { Swatches } from "@/components/ui/swatch";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { flags } from "@/lib/flags";
import { t } from "@/i18n";
import {
  blankZoneColors,
  defaultGarmentColorId,
  garmentColorOptions,
  zoneColorsFor,
} from "@/features/products/garment-colors";
import { LazyGarment } from "./lazy-garment";
import { useReducedMotion, useScrollScene } from "./motion";

const STEPS = t.home.story.steps;
const TOTAL = STEPS.length;
const COLOUR_STEP = 2;

function Progress({ step }: { step: number }) {
  return (
    <div
      className="flex gap-1.5"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={TOTAL}
      aria-valuenow={step + 1}
      aria-valuetext={t.home.story.progress(step + 1, TOTAL)}
    >
      {STEPS.map((s, i) => (
        <span
          key={s.title}
          className={cn(
            "h-0.75 flex-1 rounded-xs transition-colors duration-300 lg:w-15 lg:flex-none",
            i <= step ? "bg-brand" : "bg-line",
          )}
        />
      ))}
    </div>
  );
}

function Pill({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <span
      className={cn(
        "type-label-m inline-flex items-center gap-2 rounded-full py-2 pr-3.5 pl-3",
        dark ? "bg-inverse text-fg-inverse" : "bg-surface text-fg-secondary",
      )}
    >
      {children}
    </span>
  );
}

/** Step-specific extras under the copy (Figma storyboard 333:629). */
function StepExtra({
  step,
  config,
  colorId,
  onColor,
}: {
  step: number;
  config: ProductConfiguration | undefined;
  colorId: string | null;
  onColor: (id: string) => void;
}) {
  const s = t.home.story;
  switch (step) {
    case 0:
      return (
        <span className="type-label-m inline-flex items-center gap-2 rounded-full bg-brand-tint py-2 pr-3.5 pl-3 text-fg-brand">
          <ShieldCheck className="size-4" /> {s.licensed}
        </span>
      );
    case 1:
      return (
        <ul className="type-body-s flex flex-col gap-2 text-fg">
          <li className="flex items-center gap-2">
            <Check className="size-4 text-success" /> {s.compareGood}
          </li>
          <li className="flex items-center gap-2">
            <X className="size-4 text-danger" /> {s.compareBad}
          </li>
        </ul>
      );
    case 2: {
      const options = config ? garmentColorOptions(config).slice(0, 7) : [];
      return options.length ? (
        <Swatches label={s.steps[2].title} colors={options} value={colorId} onChange={onColor} />
      ) : null;
    }
    case 3:
      return config?.fonts.length ? (
        <ChipGroup
          label={s.fontsLabel}
          options={config.fonts.slice(0, 3).map((f) => ({ value: f.id, label: f.displayName }))}
          value={config.fonts[0]!.id}
          onChange={() => {}}
        />
      ) : null;
    case 4:
      return (
        <div className="flex w-full flex-col gap-3">
          <div className="flex flex-col items-start gap-3 rounded-lg border-2 border-brand bg-brand-tint p-5">
            <span className="type-label-s rounded-full bg-brand px-2.5 py-1 text-fg-inverse">
              {s.recommended}
            </span>
            <p className="type-heading-s flex items-center gap-2 text-fg">
              <ShieldCheck className="size-5" /> {s.makeTitle}
            </p>
            <p className="type-body-s text-fg-secondary">{s.makeBody}</p>
            <Link href={routes.studio()} className={buttonVariants()}>
              {s.makeCta}
            </Link>
          </div>
          {flags.designExport && (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-line-strong bg-surface p-5">
              <p className="type-heading-s flex items-center gap-2 text-fg">
                <Download className="size-5" /> {s.exportTitle}
              </p>
              <p className="type-body-s text-fg-secondary">{s.exportBody}</p>
              {/* UI only: export API pending (flag designExport). */}
              <Button variant="outline" disabled>
                {s.exportCta}
              </Button>
            </div>
          )}
        </div>
      );
    case 5:
      return flags.sharedDesigns ? (
        <Link href="#shared" className={buttonVariants({ variant: "outline", size: "lg" })}>
          {s.shareCta}
        </Link>
      ) : null;
    case 6:
      return (
        <div className="flex flex-wrap gap-3">
          {flags.customRequests && (
            <a href="#contact" className={buttonVariants({ size: "lg" })}>
              {s.requestCta}
            </a>
          )}
          <Link href={routes.studio()} className={buttonVariants({ variant: "ghost", size: "lg" })}>
            {s.requestAlt}
          </Link>
        </div>
      );
    default:
      return null;
  }
}

function StepCopy({
  step,
  ...extra
}: {
  step: number;
  config: ProductConfiguration | undefined;
  colorId: string | null;
  onColor: (id: string) => void;
}) {
  const s = STEPS[step]!;
  return (
    <div className="flex flex-col items-start gap-4 lg:gap-6">
      <p className="type-label-s text-fg-tertiary">
        {t.common.pager(step + 1, TOTAL)} · {t.home.story.eyebrow}
      </p>
      <h3 className="type-display-s text-fg lg:type-display-m">{s.title}</h3>
      <p className="type-body-m text-fg-secondary lg:type-body-l">{s.body}</p>
      <StepExtra step={step} {...extra} />
    </div>
  );
}

/**
 * Figma "Scroll story (pinned · 7 states)". The section pins while the real 3D hoodie stays on
 * screen and changes per step: blank → official → coloured → final. Desktop: copy left, stage
 * right; phones: stage pinned on top with the copy below. Reduced motion: no pin, every step's
 * copy is listed and the stage shows the final garment.
 */
export function ScrollStory({ config }: { config: ProductConfiguration | undefined }) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [colorId, setColorId] = useState<string | null>(null);
  const shown = reduced ? TOTAL - 1 : step;

  useScrollScene(root, ({ ScrollTrigger }, el) => {
    const pin = el.querySelector<HTMLElement>("[data-pin]");
    if (!pin) return;
    ScrollTrigger.create({
      trigger: pin,
      pin: true,
      // Pin below the sticky site header so the stage is never covered.
      start: () => `top ${document.querySelector("header")?.offsetHeight ?? 0}`,
      end: () => `+=${window.innerHeight * (TOTAL - 1) * 0.6}`,
      onUpdate: (self) => setStep(Math.min(TOTAL - 1, Math.floor(self.progress * TOTAL))),
    });
  });

  const zoneColors = useMemo(() => {
    if (!config) return undefined;
    if (shown < COLOUR_STEP) return blankZoneColors(config);
    return zoneColorsFor(config, colorId ?? defaultGarmentColorId(config));
  }, [config, shown, colorId]);

  const tag = STEPS[shown]!.stageTag;
  const zoneTags = useMemo(() => {
    if (!config || !zoneColors || shown !== COLOUR_STEP) return [];
    return config.zones.slice(0, 2).map((z) => {
      const colour = config.colors.find((c) => c.id === zoneColors[z.key])?.name ?? "";
      return t.home.story.zoneTag(z.label, colour);
    });
  }, [config, zoneColors, shown]);

  const extra = {
    config,
    colorId: colorId ?? (config ? defaultGarmentColorId(config) : null),
    onColor: setColorId,
  };

  const stage = (
    <div className="relative h-79 w-full overflow-hidden rounded-xl bg-canvas lg:h-165 lg:w-180 lg:shrink-0">
      <LazyGarment config={config} zoneColors={zoneColors} interactive={false} autoRotate />
      {zoneTags.length > 0 && (
        <>
          <span className="absolute top-1/3 left-4">
            <Pill dark>{zoneTags[1]}</Pill>
          </span>
          <span className="absolute right-4 bottom-1/4">
            <Pill dark>{zoneTags[0]}</Pill>
          </span>
        </>
      )}
      {tag && (
        <span className="absolute bottom-4 left-1/2 -translate-x-1/2">
          <Pill>{tag}</Pill>
        </span>
      )}
    </div>
  );

  return (
    <section id="story" ref={root} aria-label={t.home.story.eyebrow} className="bg-surface">
      {reduced ? (
        <div className="mx-auto flex max-w-screen-2xl flex-col gap-10 px-4 py-16 lg:flex-row lg:items-start lg:gap-20 lg:p-20">
          <ol className="flex flex-col gap-12 lg:w-120 lg:shrink-0">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <StepCopy step={i} {...extra} />
              </li>
            ))}
          </ol>
          <div className="lg:sticky lg:top-24">{stage}</div>
        </div>
      ) : (
        <div
          data-pin
          className="mx-auto flex h-svh max-w-screen-2xl flex-col gap-5 px-4 pt-6 lg:flex-row lg:items-center lg:gap-20 lg:p-20"
        >
          <div className="lg:hidden">
            <Progress step={step} />
          </div>
          <div className="lg:order-2">{stage}</div>
          <div className="flex flex-col gap-6 lg:order-1 lg:w-120 lg:shrink-0" aria-live="polite">
            <StepCopy step={step} {...extra} />
            <div className="hidden lg:block">
              <Progress step={step} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
