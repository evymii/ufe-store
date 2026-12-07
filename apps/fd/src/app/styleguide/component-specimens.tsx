"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { Swatches } from "@/components/ui/swatch";
import { Logo } from "@/components/layout/logo";

// Specimen data only: real colours and garments come from the published configuration.
const SAMPLE_COLORS = [
  { id: "brand", name: "UFE цэнхэр", hex: "var(--ufe-brand-primary)" },
  { id: "ink", name: "Хар", hex: "var(--ufe-bg-inverse)" },
  { id: "tint", name: "Цайвар цэнхэр", hex: "var(--ufe-brand-tint)" },
  { id: "white", name: "Цагаан", hex: "var(--ufe-bg-surface)" },
];
const SAMPLE_CHIPS = [
  { value: "hoodie", label: "Худи" },
  { value: "tee", label: "Футболк" },
  { value: "sweat", label: "Свитшот" },
] as const;

const VARIANTS = ["default", "outline", "ghost", "inverse", "secondary"] as const;

export function ComponentSpecimens() {
  const [chip, setChip] = useState<(typeof SAMPLE_CHIPS)[number]["value"]>("hoodie");
  const [color, setColor] = useState("brand");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-4">
        <div className="rounded-xl bg-page p-5 ring-1 ring-line">
          <Logo />
        </div>
        <div className="rounded-xl bg-inverse p-5">
          <Logo tone="dark" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-brand-tint p-5">
        {VARIANTS.map((v) => (
          <div key={v} className="flex items-center gap-3">
            <Button variant={v} size="lg">
              Товч
            </Button>
            <Button variant={v}>Товч</Button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-8">
        <ChipGroup label="Хувцас" options={SAMPLE_CHIPS} value={chip} onChange={setChip} />
        <Swatches label="Өнгө" colors={SAMPLE_COLORS} value={color} onChange={setColor} />
        <Badge variant="tag">3D загвар</Badge>
      </div>
    </div>
  );
}
