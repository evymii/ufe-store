"use client";

import { MousePointerClick } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEditorStore } from "../state/editor-store";

export function LogosPanel() {
  const config = useEditorStore((s) => s.config)!;
  const interaction = useEditorStore((s) => s.interaction);
  const beginPlacing = useEditorStore((s) => s.beginPlacing);
  const cancel = useEditorStore((s) => s.cancelInteraction);
  const activeLogo =
    interaction.mode === "placing" && interaction.pending.type === "logo"
      ? interaction.pending.logoId
      : null;
  const regions = config.regions.filter((r) => r.allowedTypes.includes("logo")).map((r) => r.label);

  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-neutral-500">
        Choose an official mark, then click the garment to place it. Allowed areas:{" "}
        {regions.join(", ")}.
      </p>
      <div className="grid grid-cols-2 gap-3">
        {config.logos.map((logo) => (
          <button
            key={logo.id}
            type="button"
            onClick={() =>
              activeLogo === logo.id ? cancel() : beginPlacing({ type: "logo", logoId: logo.id })
            }
            className={cn(
              "group flex flex-col items-center gap-2 rounded-xl border p-3 text-left transition",
              activeLogo === logo.id
                ? "border-neutral-900 bg-neutral-50 shadow-sm"
                : "border-neutral-200 hover:border-neutral-400",
            )}
            aria-pressed={activeLogo === logo.id}
          >
            <div className="grid h-20 w-full place-items-center rounded-lg bg-neutral-800 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo.url} alt="" className="size-full object-contain" draggable={false} />
            </div>
            <span className="w-full truncate text-xs font-medium">{logo.name}</span>
          </button>
        ))}
      </div>
      {activeLogo && (
        <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900">
          <MousePointerClick className="size-4 shrink-0" />
          Click a highlighted area on the garment. Press Esc to cancel.
        </div>
      )}
    </div>
  );
}
