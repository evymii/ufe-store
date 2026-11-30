"use client";

import { Check } from "lucide-react";
import type { ConfiguredColor } from "@ums/shared";
import { cn } from "@/lib/utils";

export function Swatches({
  colors,
  value,
  onChange,
  size = "md",
}: {
  colors: ConfiguredColor[];
  value: string | null;
  onChange: (id: string) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup">
      {colors.map((c) => {
        const selected = c.id === value;
        const light = parseInt(c.hex.slice(1), 16) > 0xd0d0d0;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c.name}
            title={c.name}
            onClick={() => onChange(c.id)}
            className={cn(
              "relative grid place-items-center rounded-full ring-offset-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900",
              size === "sm" ? "size-7" : "size-9",
              selected ? "ring-2 ring-neutral-900" : "ring-1 ring-black/10 hover:scale-105",
            )}
            style={{ backgroundColor: c.hex }}
          >
            {selected && (
              <Check className={cn("size-4", light ? "text-neutral-900" : "text-white")} />
            )}
          </button>
        );
      })}
    </div>
  );
}
