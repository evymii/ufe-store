"use client";

import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";

/** Labelled single-value slider (the shadcn Slider expects arrays). */
export function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  format = (v) => String(v),
  onChange,
  onCommit,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  disabled?: boolean;
}) {
  const first = (v: number | readonly number[]) =>
    Array.isArray(v) ? (v[0] as number) : (v as number);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <Label className="text-xs font-medium text-neutral-600">{label}</Label>
        <span className="tabular-nums text-neutral-500">{format(value)}</span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(v) => onChange(first(v))}
        onValueCommitted={(v) => onCommit?.(first(v))}
        aria-label={label}
      />
    </div>
  );
}
