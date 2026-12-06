"use client";

import { MousePointerClick } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEditorStore } from "../state/editor-store";
import { CapacityChips, useBodyHex } from "./panel-parts";
import { SpotPicker } from "./spot-picker";

/**
 * Figma "Editor · Logo selected": pick a mark, then tap a spot or click the garment. Tiles show
 * each logo on the garment's current body colour so light artwork stays visible.
 */
export function LogosPanel() {
  const config = useEditorStore((s) => s.config)!;
  const interaction = useEditorStore((s) => s.interaction);
  const beginPlacing = useEditorStore((s) => s.beginPlacing);
  const cancel = useEditorStore((s) => s.cancelInteraction);
  const bodyHex = useBodyHex();
  const activeLogo =
    interaction.mode === "placing" && interaction.pending.type === "logo"
      ? interaction.pending.logoId
      : null;

  return (
    <div className="space-y-5">
      <CapacityChips type="logo" />
      {activeLogo && (
        <div className="space-y-3 rounded-xl bg-brand-tint p-4" data-testid="placing-logo">
          <SpotPicker type="logo" title={t.editor.spots.placeHint} />
          <p className="type-body-s flex items-start gap-2 text-fg-secondary">
            <MousePointerClick className="mt-0.5 size-4 shrink-0" />
            {t.editor.spots.orClick}
          </p>
          <Button size="sm" variant="outline" onClick={cancel}>
            {t.editor.logos.cancel}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {config.logos.map((logo) => (
          <button
            key={logo.id}
            type="button"
            onClick={() =>
              activeLogo === logo.id ? cancel() : beginPlacing({ type: "logo", logoId: logo.id })
            }
            className="group flex flex-col gap-2 text-left outline-none"
            aria-pressed={activeLogo === logo.id}
          >
            <span
              className={cn(
                "flex h-26 w-full items-center justify-center overflow-hidden rounded-xl border-2 p-4 transition-colors group-focus-visible:ring-3 group-focus-visible:ring-ring/40",
                activeLogo === logo.id
                  ? "border-brand"
                  : "border-transparent group-hover:border-line-strong",
              )}
              style={{ backgroundColor: bodyHex ?? undefined }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logo.url}
                alt=""
                className="max-h-full max-w-full object-contain"
                draggable={false}
              />
            </span>
            <span className="type-body-s w-full truncate text-fg">{logo.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
