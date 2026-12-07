import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cn } from "@/lib/utils";
import { ComponentSpecimens } from "./component-specimens";

/**
 * Dev-only token specimen, mirroring the Figma frame "00 Foundations". It renders the real
 * Tailwind utilities, so it shows exactly what components get. Not served in production.
 */
export const metadata: Metadata = { title: "Styleguide", robots: { index: false } };

const COLORS = [
  { figma: "bg/page", swatch: "bg-page", note: "Page background" },
  { figma: "bg/canvas", swatch: "bg-canvas", note: "3D canvas and image tiles" },
  { figma: "bg/surface", swatch: "bg-surface", note: "Cards, panels, inputs" },
  { figma: "bg/muted", swatch: "bg-muted", note: "Chips, quiet fills" },
  { figma: "bg/inverse", swatch: "bg-inverse", note: "Dark band, primary button" },
  { figma: "text/primary", swatch: "bg-fg", note: "Main text" },
  { figma: "text/secondary", swatch: "bg-fg-secondary", note: "Supporting text" },
  { figma: "text/tertiary", swatch: "bg-fg-tertiary", note: "Captions" },
  { figma: "text/inverse", swatch: "bg-fg-inverse", note: "Text on dark or brand" },
  { figma: "text/brand", swatch: "bg-fg-brand", note: "Links, accents" },
  { figma: "border/default", swatch: "bg-line", note: "Dividers, card outlines" },
  { figma: "border/strong", swatch: "bg-line-strong", note: "Inputs, selected outline base" },
  { figma: "brand/primary", swatch: "bg-brand", note: "UFE blue: main actions, selected" },
  { figma: "brand/primary-hover", swatch: "bg-brand-hover", note: "Hover/pressed" },
  { figma: "brand/tint", swatch: "bg-brand-tint", note: "Selected background, badges" },
  { figma: "status/success", swatch: "bg-success", note: "In stock, paid" },
  { figma: "status/warning", swatch: "bg-warning", note: "Low stock" },
  { figma: "status/danger", swatch: "bg-danger", note: "Sold out, errors" },
] as const;

const DISPLAY_SAMPLE = "Өөрийнхөөрөө бүтээ";
const TEXT_SAMPLE = "Үнэ 160,000₮ · Хэмжээ сонгох · Өнгө";

const TYPE = [
  { name: "Display/XL · Oswald SemiBold 88", cls: "type-display-xl", sample: DISPLAY_SAMPLE },
  { name: "Display/L · Oswald SemiBold 56", cls: "type-display-l", sample: DISPLAY_SAMPLE },
  { name: "Display/M · Oswald SemiBold 40", cls: "type-display-m", sample: DISPLAY_SAMPLE },
  { name: "Display/S · Oswald Medium 24", cls: "type-display-s", sample: DISPLAY_SAMPLE },
  { name: "Heading/M · Inter Semi Bold 24", cls: "type-heading-m", sample: TEXT_SAMPLE },
  { name: "Heading/S · Inter Semi Bold 18", cls: "type-heading-s", sample: TEXT_SAMPLE },
  { name: "Body/L · Inter Regular 18", cls: "type-body-l", sample: TEXT_SAMPLE },
  { name: "Body/M · Inter Regular 16", cls: "type-body-m", sample: TEXT_SAMPLE },
  { name: "Body/S · Inter Regular 14", cls: "type-body-s", sample: TEXT_SAMPLE },
  { name: "Label/L · Inter Medium 16", cls: "type-label-l", sample: TEXT_SAMPLE },
  { name: "Label/M · Inter Medium 14", cls: "type-label-m", sample: TEXT_SAMPLE },
  { name: "Label/S · Inter Medium 12", cls: "type-label-s", sample: TEXT_SAMPLE },
] as const;

const SPACING = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 30] as const;
const RADII = ["rounded-sm", "rounded-md", "rounded-lg", "rounded-xl", "rounded-full"] as const;

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="type-label-s text-fg-tertiary">{children}</p>;
}

export default function StyleguidePage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-12 p-6 md:p-16">
      <h1 className="type-display-m text-fg">UFE Store · Foundations</h1>

      <SectionLabel>
        Colour · backgrounds use only five: white, light blue 50, light blue 100, UFE blue, black
      </SectionLabel>
      <div className="flex flex-wrap gap-x-4 gap-y-6">
        {COLORS.map((c) => (
          <div key={c.figma} className="flex w-44 flex-col gap-1.5">
            <div className={cn("h-18 rounded-md border border-line", c.swatch)} />
            <p className="type-label-m text-fg">{c.figma}</p>
            <p className="type-body-s text-fg-tertiary">
              <code>{c.swatch}</code> · {c.note}
            </p>
          </div>
        ))}
      </div>

      <SectionLabel>
        Type · Oswald (display) + Inter (text). Both cover Mongolian Cyrillic: Ө ө Ү ү
      </SectionLabel>
      <div className="flex flex-col gap-5">
        {TYPE.map((t) => (
          <div key={t.cls} className="flex flex-col gap-1 md:flex-row md:items-center md:gap-6">
            <p className="type-body-s w-65 shrink-0 text-fg-tertiary">{t.name}</p>
            <p className={cn(t.cls, "text-fg")}>{t.sample}</p>
          </div>
        ))}
      </div>

      <SectionLabel>Spacing (Tailwind 4px scale) · Radius</SectionLabel>
      <div className="flex flex-wrap items-end gap-3">
        {SPACING.map((s) => (
          <div key={s} className="flex flex-col items-center gap-1">
            <div className="bg-brand" style={{ width: `calc(var(--spacing) * ${s})`, height: 8 }} />
            <span className="type-body-s text-fg-tertiary">{s * 4}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4">
        {RADII.map((r) => (
          <div key={r} className="flex flex-col items-center gap-1">
            <div className={cn("size-16 border border-line-strong bg-canvas", r)} />
            <span className="type-body-s text-fg-tertiary">{r}</span>
          </div>
        ))}
      </div>

      <SectionLabel>Components · logo, buttons (L and M), chips, swatches, tag</SectionLabel>
      <ComponentSpecimens />
    </main>
  );
}
