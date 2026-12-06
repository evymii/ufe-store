"use client";

import { AlignCenter, AlignLeft, AlignRight, Copy, Trash2, X } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RangeField } from "@/components/ui/range-field";
import { Stepper } from "@/components/ui/stepper";
import { Swatches } from "@/components/ui/swatch";
import { cn } from "@/lib/utils";
import { useEditorStore } from "../state/editor-store";
import { SpotPicker } from "./spot-picker";

const ROTATION_STEP = 5;

/** Figma "Editor · Logo selected" › Selected layer card. */
export function Inspector() {
  const config = useEditorStore((s) => s.config)!;
  const el = useEditorStore((s) => s.doc?.elements.find((e) => e.id === s.selectedId) ?? null);
  const { updateElement, removeElement, duplicateElement, select } = useEditorStore.getState();
  const I = t.editor.inspector;

  if (!el) return null;
  const { limits } = config;
  const update = (patch: Parameters<typeof updateElement>[1], key?: string) =>
    updateElement(el.id, patch, key);

  const logo = el.type === "logo" ? config.logos.find((l) => l.id === el.logoId) : null;
  const title = el.type === "logo" ? (logo?.name ?? t.editor.layers.logo) : I.textName;
  const row = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3";
  const label = "type-body-s text-fg-secondary";

  return (
    <div className="space-y-5" aria-label={I.eyebrow} data-testid="inspector">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="type-label-s text-fg-tertiary">{I.eyebrow}</p>
          <h3 className="type-heading-s truncate">{title}</h3>
        </div>
        <Button size="icon-sm" variant="ghost" aria-label={I.close} onClick={() => select(null)}>
          <X />
        </Button>
      </div>
      {el.locked && (
        <p className="type-body-s rounded-lg bg-warning/10 px-3 py-2 text-warning">{I.locked}</p>
      )}

      {el.type === "text" && (
        <>
          <div className="space-y-2">
            <div className="flex justify-between">
              <Label htmlFor="text-content" className={label}>
                {I.text}
              </Label>
              <span
                className={cn(
                  "type-body-s tabular-nums",
                  el.text.length >= limits.maxTextLength ? "text-warning" : "text-fg-tertiary",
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
                const value = e.target.value
                  .split("\n")
                  .slice(0, limits.maxTextLines)
                  .join("\n")
                  .slice(0, limits.maxTextLength);
                update({ text: value }, "text");
              }}
            />
            {!el.text.trim() && <p className="type-body-s text-danger">{I.emptyText}</p>}
          </div>
          <div className="space-y-2">
            <p className={label}>{I.font}</p>
            <div className="grid gap-1.5" role="radiogroup" aria-label={I.font}>
              {config.fonts.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={el.fontId === f.id}
                  onClick={() => update({ fontId: f.id })}
                  className={cn(
                    "type-body-m rounded-lg border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    el.fontId === f.id
                      ? "border-brand bg-brand-tint"
                      : "border-line hover:border-line-strong",
                  )}
                >
                  {f.displayName}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className={label}>{I.color}</p>
            <Swatches
              label={I.color}
              colors={config.colors}
              value={el.colorId}
              onChange={(id) => update({ colorId: id })}
            />
          </div>
          <div className={row}>
            <span className={label}>{I.size}</span>
            <Stepper
              className="w-40"
              value={el.sizeCm}
              min={limits.textSizeCm.min}
              max={limits.textSizeCm.max}
              step={0.5}
              format={I.cm}
              onChange={(v) => update({ sizeCm: v }, "size")}
              decreaseLabel={I.decrease(I.size)}
              increaseLabel={I.increase(I.size)}
            />
          </div>
          <RangeField
            label={I.spacing}
            value={el.letterSpacing}
            min={-0.05}
            max={0.5}
            step={0.01}
            format={(v) => `${v.toFixed(2)} em`}
            onChange={(v) => update({ letterSpacing: v }, "spacing")}
          />
          {el.text.includes("\n") && (
            <RangeField
              label={I.lineHeight}
              value={el.lineHeight}
              min={0.8}
              max={2}
              step={0.05}
              format={(v) => v.toFixed(2)}
              onChange={(v) => update({ lineHeight: v }, "lineHeight")}
            />
          )}
          <div className={row}>
            <span className={label}>{I.align}</span>
            <div className="inline-flex rounded-lg border border-line-strong p-0.5">
              {(
                [
                  ["left", AlignLeft, I.alignLeft],
                  ["center", AlignCenter, I.alignCenter],
                  ["right", AlignRight, I.alignRight],
                ] as const
              ).map(([a, Icon, name]) => (
                <Button
                  key={a}
                  size="icon-sm"
                  variant={el.align === a ? "secondary" : "ghost"}
                  aria-label={name}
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

      {el.type === "logo" && logo?.tintable && logo.colorIds.length > 0 && (
        <div className="space-y-2">
          <span className={label}>{I.logoColor}</span>
          <Swatches
            label={I.logoColor}
            colors={config.colors.filter((c) => logo.colorIds.includes(c.id))}
            value={el.tintColorId}
            onChange={(id) => update({ tintColorId: id })}
          />
        </div>
      )}
      {el.type === "logo" && (
        <div className={row}>
          <span className={label}>{I.width}</span>
          <Stepper
            className="w-40"
            value={el.widthCm}
            min={limits.logoWidthCm.min}
            max={limits.logoWidthCm.max}
            step={0.5}
            format={I.cm}
            onChange={(v) => update({ widthCm: v }, "width")}
            decreaseLabel={I.decrease(I.width)}
            increaseLabel={I.increase(I.width)}
          />
        </div>
      )}

      <div className={row}>
        <span className={label}>{I.rotation}</span>
        <Stepper
          className="w-40"
          value={el.rotation}
          min={-180}
          max={180}
          step={ROTATION_STEP}
          format={(v) => `${Math.round(v)}°`}
          onChange={(v) => update({ rotation: v }, "rotation")}
          decreaseLabel={I.decrease(I.rotation)}
          increaseLabel={I.increase(I.rotation)}
        />
      </div>
      <RangeField
        label={I.opacity}
        value={el.opacity}
        min={0.1}
        max={1}
        step={0.05}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => update({ opacity: v }, "opacity")}
      />

      <SpotPicker type={el.type} movingId={el.id} />

      <div className="grid grid-cols-2 gap-2 border-t border-line pt-4">
        <Button variant="outline" onClick={() => duplicateElement(el.id)}>
          <Copy /> {I.duplicate}
        </Button>
        <Button variant="outline" className="text-danger" onClick={() => removeElement(el.id)}>
          <Trash2 /> {I.remove}
        </Button>
      </div>
    </div>
  );
}
