"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Figma "Editor" › Inspector stepper: − value +, 40px tall pill. Clamps to [min, max] and rounds
 * to `step`. Holding is not needed: values stay coarse (cm, degrees) and a slider sits elsewhere.
 */
export function Stepper({
  value,
  min,
  max,
  step,
  format,
  onChange,
  decreaseLabel,
  increaseLabel,
  editable = false,
  className,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
  /** Lets the value be typed (quantities); otherwise it is display-only. */
  editable?: boolean;
  className?: string;
}) {
  const snap = (v: number) => {
    const s = Math.round(v / step) * step;
    return Math.min(max, Math.max(min, Number(s.toFixed(4))));
  };
  return (
    <div
      className={cn(
        "flex h-10 items-center justify-between rounded-lg border border-line-strong bg-surface",
        className,
      )}
    >
      <button
        type="button"
        aria-label={decreaseLabel}
        disabled={value <= min}
        onClick={() => onChange(snap(value - step))}
        className="grid size-10 place-items-center rounded-l-lg text-fg outline-none hover:bg-canvas focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
      {editable ? (
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={format(value)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(snap(Number(e.target.value) || 0))}
          className="type-label-m w-14 [appearance:textfield] bg-transparent text-center tabular-nums outline-none [&::-webkit-inner-spin-button]:appearance-none"
        />
      ) : (
        <output className="type-label-m min-w-16 text-center tabular-nums" aria-live="polite">
          {format(value)}
        </output>
      )}
      <button
        type="button"
        aria-label={increaseLabel}
        disabled={value >= max}
        onClick={() => onChange(snap(value + step))}
        className="grid size-10 place-items-center rounded-r-lg text-fg outline-none hover:bg-canvas focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
