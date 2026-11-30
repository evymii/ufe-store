"use client";

import { AlignCenter, AlignLeft, AlignRight, Copy, RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RangeField } from "@/components/ui/range-field";
import { cn } from "@/lib/utils";
import { useEditorStore } from "../state/editor-store";
import { Swatches } from "@/components/ui/swatch";

export function Inspector() {
  const config = useEditorStore((s) => s.config)!;
  const el = useEditorStore((s) => s.doc?.elements.find((e) => e.id === s.selectedId) ?? null);
  const { updateElement, removeElement, duplicateElement, select } = useEditorStore.getState();

  if (!el) return null;
  const { limits } = config;
  const update = (patch: Parameters<typeof updateElement>[1], key?: string) =>
    updateElement(el.id, patch, key);

  const title =
    el.type === "logo" ? (config.logos.find((l) => l.id === el.logoId)?.name ?? "Logo") : "Text";
  const logo = el.type === "logo" ? config.logos.find((l) => l.id === el.logoId) : null;

  return (
    <div className="space-y-5" aria-label="Selected layer">
      <div className="flex items-center justify-between">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        <div className="flex gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Duplicate"
            onClick={() => duplicateElement(el.id)}
          >
            <Copy />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Delete"
            onClick={() => removeElement(el.id)}
          >
            <Trash2 />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Close" onClick={() => select(null)}>
            <X />
          </Button>
        </div>
      </div>
      {el.locked && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
          This layer is locked. Unlock it in Layers to move it.
        </p>
      )}

      {el.type === "text" && (
        <>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <Label htmlFor="text-content" className="text-xs font-medium text-neutral-600">
                Text
              </Label>
              <span
                className={cn(
                  "tabular-nums",
                  el.text.length >= limits.maxTextLength ? "text-amber-700" : "text-neutral-400",
                )}
              >
                {el.text.length}/{limits.maxTextLength}
              </span>
            </div>
            <Textarea
              id="text-content"
              value={el.text}
              rows={Math.min(limits.maxTextLines, 3)}
              maxLength={limits.maxTextLength}
              onChange={(e) => {
                const lines = e.target.value.split("\n");
                const value = lines
                  .slice(0, limits.maxTextLines)
                  .join("\n")
                  .slice(0, limits.maxTextLength);
                update({ text: value }, "text");
              }}
            />
            {!el.text.trim() && (
              <p className="text-xs text-red-600">
                Text can’t be empty — type something or delete the layer.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-medium text-neutral-600">Typeface</Label>
            <div className="grid gap-1.5">
              {config.fonts.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => update({ fontId: f.id })}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left text-sm transition",
                    el.fontId === f.id
                      ? "border-neutral-900 bg-neutral-50"
                      : "border-neutral-200 hover:border-neutral-400",
                  )}
                >
                  {f.displayName}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-medium text-neutral-600">Colour</Label>
            <Swatches
              label="Colour"
              colors={config.colors}
              value={el.colorId}
              onChange={(id) => update({ colorId: id })}
            />
          </div>
          <RangeField
            label="Size"
            value={el.sizeCm}
            min={limits.textSizeCm.min}
            max={limits.textSizeCm.max}
            step={0.1}
            format={(v) => `${v.toFixed(1)} cm`}
            onChange={(v) => update({ sizeCm: v }, "size")}
          />
          <RangeField
            label="Letter spacing"
            value={el.letterSpacing}
            min={-0.05}
            max={0.5}
            step={0.01}
            format={(v) => `${v.toFixed(2)} em`}
            onChange={(v) => update({ letterSpacing: v }, "spacing")}
          />
          {el.text.includes("\n") && (
            <RangeField
              label="Line height"
              value={el.lineHeight}
              min={0.8}
              max={2}
              step={0.05}
              format={(v) => v.toFixed(2)}
              onChange={(v) => update({ lineHeight: v }, "lineHeight")}
            />
          )}
          <div className="space-y-2">
            <Label className="text-xs font-medium text-neutral-600">Alignment</Label>
            <div className="inline-flex rounded-lg border border-neutral-200 p-0.5">
              {(
                [
                  ["left", AlignLeft],
                  ["center", AlignCenter],
                  ["right", AlignRight],
                ] as const
              ).map(([a, Icon]) => (
                <Button
                  key={a}
                  size="icon-sm"
                  variant={el.align === a ? "secondary" : "ghost"}
                  aria-label={`Align ${a}`}
                  aria-pressed={el.align === a}
                  onClick={() => update({ align: a })}
                >
                  <Icon />
                </Button>
              ))}
            </div>
          </div>
        </>
      )}

      {el.type === "logo" && (
        <>
          <RangeField
            label="Width"
            value={el.widthCm}
            min={limits.logoWidthCm.min}
            max={limits.logoWidthCm.max}
            step={0.5}
            format={(v) => `${v.toFixed(1)} cm`}
            onChange={(v) => update({ widthCm: v }, "width")}
          />
          {logo?.tintable && logo.colorIds.length > 0 && (
            <div className="space-y-2">
              <Label className="text-xs font-medium text-neutral-600">Logo colour</Label>
              <Swatches
                label="Logo colour"
                colors={config.colors.filter((c) => logo.colorIds.includes(c.id))}
                value={el.tintColorId}
                onChange={(id) => update({ tintColorId: id })}
              />
            </div>
          )}
        </>
      )}

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <RangeField
            label="Rotation"
            value={el.rotation}
            min={-180}
            max={180}
            step={1}
            format={(v) => `${Math.round(v)}°`}
            onChange={(v) => update({ rotation: v }, "rotation")}
          />
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Reset rotation"
          onClick={() => update({ rotation: 0 })}
        >
          <RotateCcw />
        </Button>
      </div>
      <RangeField
        label="Opacity"
        value={el.opacity}
        min={0.1}
        max={1}
        step={0.05}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => update({ opacity: v }, "opacity")}
      />
      <p className="text-xs text-neutral-400">Drag the layer on the garment to move it.</p>
    </div>
  );
}
