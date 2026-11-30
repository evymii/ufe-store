"use client";

import { Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "../state/editor-store";

export function TextPanel() {
  const config = useEditorStore((s) => s.config)!;
  const interaction = useEditorStore((s) => s.interaction);
  const beginPlacing = useEditorStore((s) => s.beginPlacing);
  const cancel = useEditorStore((s) => s.cancelInteraction);
  const placing = interaction.mode === "placing" && interaction.pending.type === "text";
  const regions = config.regions.filter((r) => r.allowedTypes.includes("text")).map((r) => r.label);

  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-neutral-500">
        Add your own lettering in an approved typeface. Up to {config.limits.maxTextLength}{" "}
        characters. Allowed areas: {regions.join(", ")}.
      </p>
      <Button
        className="w-full"
        variant={placing ? "secondary" : "default"}
        onClick={() => (placing ? cancel() : beginPlacing({ type: "text" }))}
      >
        <Type /> {placing ? "Cancel placing" : "Add text"}
      </Button>
      {placing && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900">
          Click a highlighted area on the garment. Press Esc to cancel.
        </p>
      )}
      <div className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-neutral-500">
          Available typefaces
        </h3>
        <ul className="space-y-1 text-sm">
          {config.fonts.map((f) => (
            <li
              key={f.id}
              className="flex justify-between rounded-lg border border-neutral-100 px-3 py-2"
            >
              <span>{f.displayName}</span>
              <span className="text-xs text-neutral-400">{f.family}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
