"use client";

import { useEditorStore } from "../state/editor-store";
import { Swatches } from "@/components/ui/swatch";

export function ColorsPanel() {
  const config = useEditorStore((s) => s.config)!;
  const zoneColors = useEditorStore((s) => s.doc?.zoneColors ?? {});
  const setZoneColor = useEditorStore((s) => s.setZoneColor);
  const byId = new Map(config.colors.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      {config.zones.map((zone) => {
        const colors = zone.colorIds.map((id) => byId.get(id)).filter((c) => !!c);
        const current = zoneColors[zone.key] ?? null;
        return (
          <section key={zone.key} className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-medium">{zone.label}</h3>
              <span className="text-xs text-neutral-500">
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
