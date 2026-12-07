"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "@/lib/utils";

export interface ChipOption<V extends string> {
  value: V;
  label: string;
}

/**
 * Figma "01 Components" › Chip: single choice among a few options (garment type, zone, lettering
 * style). Outline when idle, filled inverse when selected. Arrow keys move between chips.
 */
export function ChipGroup<V extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly ChipOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
  label: string;
  className?: string;
}) {
  return (
    <RadioGroup
      aria-label={label}
      value={value ?? ""}
      onValueChange={(v) => onChange(v as V)}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {options.map((o) => (
        <Radio.Root
          key={o.value}
          value={o.value}
          className="type-label-m inline-flex h-10 shrink-0 cursor-pointer items-center rounded-full border border-line-strong bg-surface px-4 whitespace-nowrap text-fg transition-colors outline-none hover:border-fg focus-visible:ring-3 focus-visible:ring-ring/40 data-checked:border-inverse data-checked:bg-inverse data-checked:text-fg-inverse"
        >
          {o.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
