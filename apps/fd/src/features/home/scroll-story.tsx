"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Check, Download, ShieldCheck, X } from "lucide-react";
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";
import { STORY_STEP_COUNT, type HomeSectionDto, type ProductConfiguration } from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { useNearViewport } from "./lazy-garment";
import { useMotion, useReducedMotion, pinBelowHeader, useScrollScene } from "./motion";
import {
  STORY_COLOUR_STEP,
  STORY_REST_STEP,
  STORY_REST_X,
  STORY_STEPS,
  stepProgress,
} from "./story-choreography";
import { useHorizontalSwipe } from "./swipe";

const StoryStage = dynamic(() => import("./story-stage").then((m) => m.StoryStage), {
  ssr: false,
});

type StoryContent = HomeSectionDto<"story">;

/** The content schema keeps exactly as many steps as the 3D choreography has. */
const TOTAL = STORY_STEPS;
const COLOUR_STEP = STORY_COLOUR_STEP;
/** How long a swipe's smooth scroll takes to arrive (Lenis, lerp 0.12): later swipes chain from it. */
const SWIPE_GLIDE_MS = 900;
if (STORY_STEP_COUNT !== STORY_STEPS)
  throw new Error("Scroll story content and choreography disagree on steps");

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
      {Array.from({ length: TOTAL }, (_, i) => (
        <span
          key={i}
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
interface StepProps {
  step: number;
  content: StoryContent;
  config: ProductConfiguration | undefined;
  colorId: string | null;
  onColor: (id: string) => void;
}

function StepExtra({ step, content: c, config, colorId, onColor }: StepProps) {
  const s = t.home.story;
  switch (step) {
    case 0:
      return (
        <span className="type-label-m inline-flex items-center gap-2 rounded-full bg-brand-tint py-2 pr-3.5 pl-3 text-fg-brand">
          <ShieldCheck className="size-4" /> {c.licensed}
        </span>
      );
    case COLOUR_STEP: {
      const options = config ? garmentColorOptions(config).slice(0, 7) : [];
      return options.length ? (
        <Swatches
          label={c.steps[COLOUR_STEP]!.title}
          colors={options}
          value={colorId}
          onChange={onColor}
        />
      ) : null;
    }
    case 2:
      return (
        <ul className="type-body-s flex flex-col gap-2 text-fg">
          <li className="flex items-center gap-2">
            <Check className="size-4 text-success" /> {c.compareGood}
          </li>
          <li className="flex items-center gap-2">
            <X className="size-4 text-danger" /> {c.compareBad}
          </li>
        </ul>
      );
    case 4:
      // Phones: each option is one row (title + button) so the step fits above the tab bar;
      // the descriptions show from desktop width up.
      return (
        <div className="flex w-full flex-col gap-3">
          <div className="relative mt-3 flex flex-col items-start gap-3 rounded-lg border-2 border-brand bg-brand-tint px-4 pt-5 pb-3 lg:mt-0 lg:p-5">
            {/* Phones: the badge sits on the card's top border and takes no height. */}
            <span className="type-label-s absolute -top-3 left-4 rounded-full bg-brand px-2.5 py-1 text-fg-inverse lg:static">
              {s.recommended}
            </span>
            <div className="flex w-full items-center justify-between gap-3 lg:flex-col lg:items-start">
              <p className="type-label-l lg:type-heading-s flex items-center gap-2 text-fg">
                <ShieldCheck className="size-5 shrink-0" /> {c.makeTitle}
              </p>
              <p className="type-body-s hidden text-fg-secondary lg:block">{c.makeBody}</p>
              <Link href={routes.studio()} className={cn(buttonVariants(), "shrink-0")}>
                {c.makeCta}
              </Link>
            </div>
          </div>
          {flags.designExport && (
            <div className="flex w-full items-center justify-between gap-3 rounded-lg border border-line-strong bg-surface px-4 py-3 lg:flex-col lg:items-start lg:p-5">
              <p className="type-label-l lg:type-heading-s flex items-center gap-2 text-fg">
                <Download className="size-5 shrink-0" /> {c.exportTitle}
              </p>
              <p className="type-body-s hidden text-fg-secondary lg:block">{c.exportBody}</p>
              {/* UI only: export API pending (flag designExport). */}
              <Button variant="outline" disabled className="shrink-0">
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

function StepCopy(props: StepProps) {
  const { step, content } = props;
  const s = content.steps[step]!;
  return (
    <div className="flex flex-col items-start gap-4 lg:gap-6">
      <p className="type-label-s text-fg-tertiary">
        {t.common.pager(step + 1, TOTAL)} · {content.eyebrow}
      </p>
      <h3 className="type-display-s text-fg lg:type-display-m">{s.title}</h3>
      <p className="type-body-m text-fg-secondary lg:type-body-l">{s.body}</p>
      <StepExtra {...props} />
    </div>
  );
}

/**
 * Figma "Scroll story (pinned · 7 states)". The section pins while the real 3D hoodie stays on
 * screen; scrolling turns it and adds to it step by step (story-choreography.ts): blank →
 * colour → chest logo → left sleeve + logo → back + print → front again → packed. Desktop: copy
 * left, stage right; phones: stage pinned on top with the copy below. Reduced motion: no pin,
 * every step's copy is listed and the stage shows the finished garment from the front.
 */
export function ScrollStory({
  content,
  config,
}: {
  content: StoryContent;
  config: ProductConfiguration | undefined;
}) {
  const root = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const near = useNearViewport(stageRef);
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [colorId, setColorId] = useState<string | null>(null);
  const shown = reduced ? STORY_REST_STEP : step;
  /** Continuous scroll position in steps (0…TOTAL); read by the 3D stage every frame. */
  const progress = useRef(0);
  useEffect(() => {
    if (reduced) progress.current = STORY_REST_X;
  }, [reduced]);

  const motion = useMotion();
  const trigger = useRef<ScrollTriggerType | null>(null);
  const swipeTarget = useRef<{ step: number; at: number } | null>(null);

  useScrollScene(root, ({ ScrollTrigger }, el) => {
    const pin = el.querySelector<HTMLElement>("[data-pin]");
    if (!pin) return;
    trigger.current = ScrollTrigger.create({
      trigger: pin,
      pin: true,
      start: pinBelowHeader,
      // A little more room per step than before: each step now holds a turn and a reveal.
      end: () => `+=${window.innerHeight * (TOTAL - 1) * 0.8}`,
      onUpdate: (self) => {
        progress.current = self.progress * TOTAL;
        setStep(Math.min(TOTAL - 1, Math.floor(self.progress * TOTAL)));
      },
    });
    return () => {
      trigger.current = null;
    };
  });

  // Sideways swipes (trackpad, drag, touch) step through the story like scrolling does: one
  // swipe → the next step, settled. Past either end the page moves on to the neighbouring section.
  useHorizontalSwipe(
    root,
    (direction) => {
      const st = trigger.current;
      if (!st || !motion) return;
      // A quick second swipe counts from where the first one is heading, not from where the
      // smooth scroll has got to so far.
      const pending = swipeTarget.current;
      const current =
        pending && performance.now() - pending.at < SWIPE_GLIDE_MS
          ? pending.step
          : Math.min(TOTAL - 1, Math.floor(progress.current));
      const target = current + direction;
      swipeTarget.current = { step: Math.max(-1, Math.min(TOTAL, target)), at: performance.now() };
      const span = st.end - st.start;
      const y =
        target >= TOTAL
          ? st.end + window.innerHeight * 0.5
          : target < 0
            ? st.start - window.innerHeight * 0.5
            : st.start + span * stepProgress(target);
      motion.scrollTo(y);
    },
    // Only while the story is on screen and pinned; elsewhere sideways gestures are the browser's.
    () => !!trigger.current?.isActive,
  );

  const garmentColorId = colorId ?? (config ? defaultGarmentColorId(config) : null);
  const zoneColors = useMemo(() => {
    if (!config) return undefined;
    if (shown < COLOUR_STEP) return blankZoneColors(config);
    return zoneColorsFor(config, garmentColorId);
  }, [config, shown, garmentColorId]);
  const garmentHex = config?.colors.find((c) => c.id === garmentColorId)?.hex ?? null;

  const tag = content.steps[shown]!.stageTag;
  const zoneTags = useMemo(() => {
    if (!config || !zoneColors || shown !== COLOUR_STEP) return [];
    return config.zones.slice(0, 2).map((z) => {
      const colour = config.colors.find((c) => c.id === zoneColors[z.key])?.name ?? "";
      return t.home.story.zoneTag(z.label, colour);
    });
  }, [config, zoneColors, shown]);

  const extra = { content, config, colorId: garmentColorId, onColor: setColorId };

  const stage = (
    <div
      ref={stageRef}
      // Phones: a third of the screen (never taller than before), so every step's copy fits
      // above the tab bar without the stage changing size between steps.
      className="relative h-[34svh] max-h-79 w-full overflow-hidden rounded-xl bg-canvas lg:h-165 lg:max-h-none lg:w-180 lg:shrink-0"
    >
      {near && config && zoneColors && (
        <StoryStage
          config={config}
          zoneColors={zoneColors}
          garmentHex={garmentHex}
          lettering={content.lettering || null}
          progress={progress}
        />
      )}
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
    <section
      id="story"
      ref={root}
      aria-label={content.eyebrow || t.home.story.label}
      className="bg-surface"
    >
      {reduced ? (
        <div className="mx-auto flex max-w-screen-2xl flex-col gap-10 px-4 py-16 lg:flex-row lg:items-start lg:gap-20 lg:p-20">
          <ol className="flex flex-col gap-12 lg:w-120 lg:shrink-0">
            {content.steps.map((_, i) => (
              <li key={i}>
                <StepCopy step={i} {...extra} />
              </li>
            ))}
          </ol>
          <div className="lg:sticky lg:top-24">{stage}</div>
        </div>
      ) : (
        <div
          data-pin
          // touch-pan-y: a sideways finger reaches the swipe handler instead of panning.
          className="mx-auto flex h-svh max-w-screen-2xl touch-pan-y flex-col gap-5 px-4 pt-6 lg:flex-row lg:items-center lg:gap-20 lg:p-20"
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
