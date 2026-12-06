"use client";

import { MousePointerClick, Type } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "../state/editor-store";
import { CapacityChips } from "./panel-parts";
import { SpotPicker } from "./spot-picker";

export function TextPanel() {
  const config = useEditorStore((s) => s.config)!;
  const interaction = useEditorStore((s) => s.interaction);
  const beginPlacing = useEditorStore((s) => s.beginPlacing);
  const cancel = useEditorStore((s) => s.cancelInteraction);
  const placing = interaction.mode === "placing" && interaction.pending.type === "text";

  return (
    <div className="space-y-5">
      <CapacityChips type="text" />
      {placing ? (
        <div className="space-y-3 rounded-xl bg-brand-tint p-4" data-testid="placing-text">
          <SpotPicker type="text" title={t.editor.spots.placeHint} />
          <p className="type-body-s flex items-start gap-2 text-fg-secondary">
            <MousePointerClick className="mt-0.5 size-4 shrink-0" />
            {t.editor.spots.orClick}
          </p>
          <Button size="sm" variant="outline" onClick={cancel}>
            {t.editor.text.cancel}
          </Button>
        </div>
      ) : (
        <Button className="w-full" onClick={() => beginPlacing({ type: "text" })}>
          <Type /> {t.editor.text.add}
        </Button>
      )}
      <p className="type-body-s text-fg-secondary">
        {t.editor.text.limit(config.limits.maxTextLength)}
      </p>
      <section className="space-y-2">
        <h3 className="type-label-s text-fg-tertiary">{t.editor.text.fonts}</h3>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {config.fonts.map((f) => (
            <li key={f.id} className="flex items-baseline justify-between gap-3 px-4 py-3">
              <span className="type-body-m">{f.displayName}</span>
              <span className="type-body-s text-fg-tertiary">{f.family}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
