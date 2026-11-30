"use client";

import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Trash2,
  Type,
  Unlock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEditorStore } from "../state/editor-store";

export function LayersPanel() {
  const config = useEditorStore((s) => s.config)!;
  const elements = useEditorStore((s) => s.doc?.elements ?? []);
  const selectedId = useEditorStore((s) => s.selectedId);
  const { select, updateElement, removeElement, duplicateElement, moveLayer } =
    useEditorStore.getState();

  if (!elements.length)
    return (
      <p className="text-sm text-neutral-500">No layers yet. Add a logo or text to get started.</p>
    );

  const regionLabel = (id: string) => config.regions.find((r) => r.id === id)?.label ?? "";
  // Top of the stack first.
  const ordered = [...elements].reverse();

  return (
    <ul className="space-y-1.5" aria-label="Layers">
      {ordered.map((el, i) => {
        const name =
          el.type === "logo"
            ? (config.logos.find((l) => l.id === el.logoId)?.name ?? "Logo")
            : `“${el.text.replace(/\n/g, " ")}”`;
        return (
          <li
            key={el.id}
            className={cn(
              "group flex items-center gap-2 rounded-lg border px-2 py-1.5",
              el.id === selectedId ? "border-neutral-900 bg-neutral-50" : "border-neutral-200",
            )}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
              onClick={() => select(el.id)}
            >
              {el.type === "logo" ? (
                <ImageIcon className="size-4 shrink-0 text-neutral-500" />
              ) : (
                <Type className="size-4 shrink-0 text-neutral-500" />
              )}
              <span className="min-w-0">
                <span
                  className={cn(
                    "block truncate text-sm",
                    el.hidden && "text-neutral-400 line-through",
                  )}
                >
                  {name}
                </span>
                <span className="block text-[11px] text-neutral-400">
                  {regionLabel(el.regionId)}
                </span>
              </span>
            </button>
            <div className="flex items-center opacity-70 group-hover:opacity-100">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Move up"
                disabled={i === 0}
                onClick={() => moveLayer(el.id, "up")}
              >
                <ArrowUp />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Move down"
                disabled={i === ordered.length - 1}
                onClick={() => moveLayer(el.id, "down")}
              >
                <ArrowDown />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={el.hidden ? "Show" : "Hide"}
                onClick={() => updateElement(el.id, { hidden: !el.hidden })}
              >
                {el.hidden ? <EyeOff /> : <Eye />}
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={el.locked ? "Unlock" : "Lock"}
                onClick={() => updateElement(el.id, { locked: !el.locked })}
              >
                {el.locked ? <Lock /> : <Unlock />}
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Duplicate"
                onClick={() => duplicateElement(el.id)}
              >
                <Copy />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Delete"
                onClick={() => removeElement(el.id)}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
