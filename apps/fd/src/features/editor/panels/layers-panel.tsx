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
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEditorStore } from "../state/editor-store";

export function LayersPanel() {
  const config = useEditorStore((s) => s.config)!;
  const elements = useEditorStore((s) => s.doc?.elements ?? []);
  const selectedId = useEditorStore((s) => s.selectedId);
  const { select, updateElement, removeElement, duplicateElement, moveLayer } =
    useEditorStore.getState();
  const L = t.editor.layers;

  if (!elements.length) return <p className="type-body-s text-fg-secondary">{L.empty}</p>;

  const regionLabel = (id: string) => config.regions.find((r) => r.id === id)?.label ?? "";
  // Top of the stack first.
  const ordered = [...elements].reverse();

  return (
    <ul className="space-y-2" aria-label={t.editor.tools.layers}>
      {ordered.map((el, i) => {
        const name =
          el.type === "logo"
            ? (config.logos.find((l) => l.id === el.logoId)?.name ?? L.logo)
            : `“${el.text.replace(/\n/g, " ")}”`;
        return (
          <li
            key={el.id}
            className={cn(
              "group flex items-center gap-2 rounded-xl border px-2 py-2 transition-colors",
              el.id === selectedId ? "border-brand bg-brand-tint" : "border-line bg-surface",
            )}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
              onClick={() => select(el.id)}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-fg-secondary">
                {el.type === "logo" ? (
                  <ImageIcon className="size-4" />
                ) : (
                  <Type className="size-4" />
                )}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "type-label-m block truncate",
                    el.hidden && "text-fg-tertiary line-through",
                  )}
                >
                  {name}
                </span>
                <span className="type-body-s block text-fg-tertiary">
                  {regionLabel(el.regionId)}
                </span>
              </span>
            </button>
            <div className="flex items-center opacity-70 group-hover:opacity-100">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={L.up}
                disabled={i === 0}
                onClick={() => moveLayer(el.id, "up")}
              >
                <ArrowUp />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={L.down}
                disabled={i === ordered.length - 1}
                onClick={() => moveLayer(el.id, "down")}
              >
                <ArrowDown />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={el.hidden ? L.show : L.hide}
                onClick={() => updateElement(el.id, { hidden: !el.hidden })}
              >
                {el.hidden ? <EyeOff /> : <Eye />}
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={el.locked ? L.unlock : L.lock}
                onClick={() => updateElement(el.id, { locked: !el.locked })}
              >
                {el.locked ? <Lock /> : <Unlock />}
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t.editor.inspector.duplicate}
                onClick={() => duplicateElement(el.id)}
              >
                <Copy />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t.editor.inspector.remove}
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
