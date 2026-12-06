"use client";

import type { ElementType } from "@ums/shared";
import { t } from "@/i18n";
import { useEditorStore } from "../state/editor-store";

/** Hex of the garment's first zone (the body), for previews drawn "on the garment". */
export function useBodyHex() {
  return useEditorStore((s) => {
    const zone = s.config?.zones[0];
    const id = zone ? s.doc?.zoneColors[zone.key] : undefined;
    return s.config?.colors.find((c) => c.id === id)?.hex ?? null;
  });
}

/** "Урд тал: 1 / 2" for every region of this type that already holds something. */
export function CapacityChips({ type }: { type: ElementType }) {
  const config = useEditorStore((s) => s.config)!;
  const elements = useEditorStore((s) => s.doc?.elements ?? []);
  const used = config.regions
    .filter((r) => r.allowedTypes.includes(type))
    .map((r) => ({ r, n: elements.filter((e) => e.regionId === r.id).length }))
    .filter((x) => x.n > 0);
  if (!used.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {used.map(({ r, n }) => (
        <li
          key={r.id}
          className="type-body-s rounded-lg bg-brand-tint px-3 py-1.5 font-medium text-fg"
        >
          {t.editor.capacity(r.label, n, r.maxElements)}
        </li>
      ))}
    </ul>
  );
}
