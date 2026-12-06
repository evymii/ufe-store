"use client";

import type { ElementType } from "@ums/shared";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useEditorStore, useViewStore } from "../state/editor-store";
import { applySpot, spotOptions } from "../state/spots";

/**
 * Chips for the admin-defined placement spots ("Зүүн цээж", "Ар тал"…). While placing they drop
 * the new element there; with a layer selected they move it. The current spot is highlighted.
 */
export function SpotPicker({
  type,
  movingId = null,
  title = t.editor.spots.title,
}: {
  type: ElementType;
  movingId?: string | null;
  title?: string;
}) {
  const config = useEditorStore((s) => s.config)!;
  const doc = useEditorStore((s) => s.doc)!;
  const current = useEditorStore((s) =>
    movingId ? s.doc?.elements.find((e) => e.id === movingId) : undefined,
  );
  const ready = useViewStore((s) => s.garmentReady);
  const options = spotOptions(config, doc, type, movingId);
  if (!options.length) return null;

  const near = (a: readonly number[], b: readonly number[]) =>
    Math.abs(a[0]! - b[0]!) < 0.01 && Math.abs(a[1]! - b[1]!) < 0.01;

  return (
    <div className="space-y-2" role="group" aria-label={title}>
      <p className="type-body-s text-fg-secondary">{title}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active =
            !!current && current.regionId === o.region.id && near(current.uv, o.spot.uv);
          const disabled = o.full && current?.regionId !== o.region.id;
          return (
            <button
              key={`${o.region.id}:${o.spot.key}`}
              type="button"
              disabled={!ready || disabled || current?.locked}
              aria-pressed={active}
              title={disabled ? t.editor.spots.full(o.region.label) : undefined}
              onClick={() => applySpot(o)}
              className={cn(
                "type-label-m h-9 rounded-full border px-3.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-40",
                active
                  ? "border-brand bg-brand-tint text-fg-brand"
                  : "border-line-strong bg-surface text-fg hover:border-brand",
              )}
            >
              {o.spot.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
