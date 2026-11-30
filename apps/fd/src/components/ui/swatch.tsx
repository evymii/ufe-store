"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { ConfiguredColor } from "@ums/shared";
import { cn } from "@/lib/utils";

/**
 * Figma "01 Components" › Swatch: 44px touch target, 32px colour dot with a hairline edge, brand
 * ring when selected. Colours come from the published configuration. Figma: "Always pair with
 * the colour name in text" — callers show the selected name next to the group.
 */
export function Swatches({
  colors,
  value,
  onChange,
  label,
  className,
}: {
  colors: readonly ConfiguredColor[];
  value: string | null;
  onChange: (id: string) => void;
  /** Accessible name of the group, e.g. the zone it colours. */
  label?: string;
  className?: string;
}) {
  return (
    <RadioGroup
      aria-label={label}
      value={value ?? ""}
      onValueChange={(id) => onChange(String(id))}
      className={cn("flex flex-wrap gap-1", className)}
    >
      {colors.map((c) => (
        <Radio.Root
          key={c.id}
          value={c.id}
          aria-label={c.name}
          title={c.name}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-2 border-transparent transition-colors outline-none hover:border-line-strong focus-visible:ring-3 focus-visible:ring-ring/40 data-checked:border-brand"
        >
          <span
            aria-hidden
            className="size-8 rounded-full ring-1 ring-fg/15 ring-inset"
            style={{ backgroundColor: c.hex }}
          />
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
