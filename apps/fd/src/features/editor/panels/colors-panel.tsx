"use client";

import { Swatches } from "@/components/ui/swatch";
import { useEditorStore } from "../state/editor-store";

/** Figma "Editor · Colours": one swatch group per zone, current colour named on the right. */
export function ColorsPanel() {
  const config = useEditorStore((s) => s.config)!;
  const zoneColors = useEditorStore((s) => s.doc?.zoneColors ?? {});
  const setZoneColor = useEditorStore((s) => s.setZoneColor);
  const byId = new Map(config.colors.map((c) => [c.id, c]));

  return (
    <div className="divide-y divide-line">
      {config.zones.map((zone) => {
        const colors = zone.colorIds.map((id) => byId.get(id)).filter((c) => !!c);
        const current = zoneColors[zone.key] ?? null;
        return (
          <section key={zone.key} className="space-y-3 py-5 first:pt-0">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="type-label-l">{zone.label}</h3>
              <span className="type-body-s truncate text-fg-secondary">
                {current ? byId.get(current)?.name : "—"}
              </span>
            </div>
            <Swatches
              label={zone.label}
              colors={colors}
              value={current}
              onChange={(id) => setZoneColor(zone.key, id)}
            />
          </section>
        );
      })}
    </div>
  );
}
