"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Shirt } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { ThreadLine } from "./thread-line";
import { useReducedMotion, useScrollScene } from "./motion";

/**
 * UI only (flag `sharedDesigns`): there is no shared-designs API yet, so the ring shows sample
 * slots with the save counts from the mockup. Backend needs: docs/status.md.
 */
const SAMPLE = [128, 111, 94, 77, 60, 43, 26, 21, 14].map((saves, i) => ({
  id: `sample-${i + 1}`,
  name: t.home.shared.sample(i + 1),
  saves,
}));
const STEP_DEG = 360 / SAMPLE.length;

type View = "ring" | "gallery" | "list";
const VIEWS: View[] = ["ring", "gallery", "list"];

function DesignCard({
  name,
  saves,
  className,
}: {
  name: string;
  saves: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-72.5 w-52.5 flex-col overflow-hidden rounded-lg border border-line bg-surface p-4",
        className,
      )}
    >
      <div className="grid flex-1 place-items-center rounded-md bg-canvas" aria-hidden>
        <Shirt className="size-20 stroke-1 text-line-strong" />
      </div>
      <p className="type-label-m mt-4 text-fg">{name}</p>
      <p className="type-body-s text-fg-tertiary">{t.home.shared.saves(saves)}</p>
    </div>
  );
}

/**
 * Figma "Shared designs · ring of cards": CSS 3D ring (preserve-3d; each card rotateY + translateZ,
 * back faces hidden). Scrolling turns the ring; on touch it can also be dragged.
 */
export function SharedDesigns() {
  const root = useRef<HTMLElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [view, setView] = useState<View>("ring");
  const angle = useRef({ scroll: 0, drag: 0 });

  const apply = () => {
    const el = ring.current;
    if (el)
      el.style.transform = `rotateX(-4deg) rotateY(${12 + angle.current.scroll + angle.current.drag}deg)`;
  };

  useScrollScene(
    root,
    ({ ScrollTrigger }, el) => {
      if (view !== "ring") return;
      ScrollTrigger.create({
        trigger: el,
        start: "top bottom",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          angle.current.scroll = -self.progress * 360;
          apply();
        },
      });
    },
    [view],
  );

  // Drag to turn (touch and mouse); scroll keeps working because only horizontal moves count.
  const drag = useRef<{ x: number; start: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, start: angle.current.drag };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    angle.current.drag = drag.current.start + (e.clientX - drag.current.x) * 0.3;
    apply();
  };
  const endDrag = () => (drag.current = null);

  return (
    <section
      id="shared"
      ref={root}
      aria-labelledby="shared-title"
      className="relative overflow-hidden bg-canvas"
    >
      <ThreadLine variant="shared" className="hidden lg:block" />
      <div className="relative mx-auto flex max-w-screen-2xl flex-col gap-10 px-4 py-16 lg:min-h-225 lg:px-20 lg:py-18">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="flex flex-col gap-3">
            <p className="type-label-s text-fg-tertiary">{t.home.shared.eyebrow}</p>
            <h2 id="shared-title" className="type-display-m text-fg lg:type-display-l">
              {t.home.shared.title}
            </h2>
          </div>
          <div role="group" className="flex gap-4 lg:mt-3 lg:flex-col lg:gap-2">
            {VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className="type-label-s flex items-center gap-2.5 text-fg-tertiary aria-pressed:text-fg"
              >
                <span className={cn("size-2", view === v ? "bg-brand" : "bg-transparent")} />
                {t.home.shared.views[v]}
              </button>
            ))}
          </div>
        </div>

        {view === "ring" && !reduced ? (
          <div
            className="relative mx-auto h-110 w-full max-w-275 touch-pan-y select-none perspective-[1700px] lg:h-135"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onPointerLeave={endDrag}
            aria-label={t.home.shared.dragHint}
          >
            <div
              ref={ring}
              className="absolute inset-0 transform-3d [--ring-radius:18rem] lg:[--ring-radius:27.5rem]"
              style={{ transform: "rotateX(-4deg) rotateY(12deg)" }}
            >
              {SAMPLE.map((d, i) => (
                <div
                  key={d.id}
                  className="absolute top-1/2 left-1/2 -mt-36 -ml-26 transform-3d"
                  style={{
                    transform: `rotateY(${i * STEP_DEG}deg) translateZ(var(--ring-radius))`,
                  }}
                >
                  <DesignCard name={d.name} saves={d.saves} className="backface-hidden" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            className={cn(
              view === "list"
                ? "flex flex-col divide-y divide-line rounded-lg bg-surface"
                : "grid grid-cols-2 justify-items-center gap-4 sm:grid-cols-3 lg:grid-cols-5",
            )}
          >
            {SAMPLE.map((d) =>
              view === "list" ? (
                <div key={d.id} className="flex items-center justify-between p-4">
                  <span className="type-label-m text-fg">{d.name}</span>
                  <span className="type-body-s text-fg-tertiary">
                    {t.home.shared.saves(d.saves)}
                  </span>
                </div>
              ) : (
                <DesignCard key={d.id} name={d.name} saves={d.saves} />
              ),
            )}
          </div>
        )}

        <div className="flex flex-col items-start gap-4 lg:w-105">
          <p className="type-body-l text-fg-secondary">{t.home.shared.body}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={routes.studio()} className={buttonVariants({ size: "lg" })}>
              {t.home.shared.shareCta}
            </Link>
            {/* UI only until the gallery page exists (flag sharedDesigns). */}
            <Button variant="outline" size="lg" disabled>
              {t.home.shared.allCta}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
