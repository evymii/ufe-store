"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, Circle, Minus, Plus, X } from "lucide-react";
import {
  DEFAULT_CURRENCY,
  STANDARD_SIZES,
  formatMoney,
  type ProductReadinessDto,
  type SizeStock,
} from "@ums/shared";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils";
import { NativeSelect, ProductThumb } from "./common";

/* Field --------------------------------------------------------------------------------------- */

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="type-label-m block">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-fg-tertiary">{hint}</p>}
    </div>
  );
}

/* Price --------------------------------------------------------------------------------------- */

const groupDigits = (digits: string) => (digits ? Number(digits).toLocaleString("en-US") : "");

/**
 * Whole-tögrög price input: digits only, grouped as you type (`160,000`), currency symbol fixed
 * at the end. `value`/`onChange` are integer minor units, like the API.
 */
export function PriceInput({
  id,
  value,
  onChange,
  className,
  ...rest
}: {
  id?: string;
  value: number;
  onChange: (minor: number) => void;
  className?: string;
} & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const major = value ? String(Math.round(value / 100)) : "";
  return (
    <div className={cn("relative", className)}>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        value={groupDigits(major)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
          onChange(digits ? Number(digits) * 100 : 0);
        }}
        className="h-10 pr-8 text-right tabular-nums"
        {...rest}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg-tertiary">
        ₮
      </span>
    </div>
  );
}

/* Category ------------------------------------------------------------------------------------ */

const MAX_CATEGORY_CHIPS = 12;

/** Category as one-tap chips (there are only a handful); hidden categories are marked. */
export function CategoryChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: adminApi.categories });
  if (!categories.data) return <div className="h-10 animate-pulse rounded-full bg-canvas" />;
  const list = categories.data.filter((c) => c.status !== "ARCHIVED");
  // Chips stay scannable up to a dozen; past that a dropdown is quicker.
  if (list.length > MAX_CATEGORY_CHIPS)
    return (
      <NativeSelect
        aria-label="Category"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 max-w-sm"
      >
        <option value="" disabled>
          Choose a category…
        </option>
        {list.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.status !== "PUBLISHED" ? " (hidden)" : ""}
          </option>
        ))}
      </NativeSelect>
    );
  return (
    <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-2">
      {list.map((c) => {
        const on = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(c.id)}
            className={cn(
              "type-label-m inline-flex h-9 items-center gap-1.5 rounded-full border px-4 transition-colors",
              on
                ? "border-inverse bg-inverse text-fg-inverse"
                : "border-line-strong bg-surface hover:border-fg",
            )}
          >
            {on && <Check className="size-3.5" />}
            {c.name}
            {c.status !== "PUBLISHED" && <span className="text-xs opacity-60">· hidden</span>}
          </button>
        );
      })}
      <Link
        href="/admin/categories"
        className="type-label-m inline-flex h-9 items-center gap-1 rounded-full px-3 text-fg-brand hover:bg-brand-tint"
      >
        <Plus className="size-3.5" /> New
      </Link>
    </div>
  );
}

/* Sizes --------------------------------------------------------------------------------------- */

/** Tiny stepper for stock counts; typing works too. */
export function StockStepper({
  value,
  onChange,
  label,
  onCommit,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  /** Called on blur / after a step, for inputs that persist on commit. */
  onCommit?: (n: number) => void;
}) {
  const set = (n: number, commit = false) => {
    const v = Math.max(0, Math.min(1_000_000, Math.round(n) || 0));
    onChange(v);
    if (commit) onCommit?.(v);
  };
  return (
    <div className="flex h-8 items-center rounded-md border border-line-strong bg-surface">
      <button
        type="button"
        aria-label={`Fewer ${label}`}
        onClick={() => set(value - 1, true)}
        className="grid h-full w-7 place-items-center text-fg-secondary hover:text-fg"
      >
        <Minus className="size-3" />
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")))}
        onBlur={() => onCommit?.(value)}
        onFocus={(e) => e.target.select()}
        className="h-full w-full min-w-0 bg-transparent text-center text-sm tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label={`More ${label}`}
        onClick={() => set(value + 1, true)}
        className="grid h-full w-7 place-items-center text-fg-secondary hover:text-fg"
      >
        <Plus className="size-3" />
      </button>
    </div>
  );
}

/** Toggle row of standard sizes plus a free-text size; used to build or extend a size run. */
export function SizePresets({
  selected,
  onToggle,
  onAdd,
}: {
  selected: string[];
  onToggle: (size: string) => void;
  onAdd: (size: string) => void;
}) {
  const [custom, setCustom] = useState("");
  const has = (s: string) => selected.some((x) => x.toUpperCase() === s.toUpperCase());
  const add = () => {
    const s = custom.trim();
    if (s && !has(s)) onAdd(s);
    setCustom("");
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {STANDARD_SIZES.map((s) => {
        const on = has(s);
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(s)}
            className={cn(
              "type-label-m h-9 min-w-11 rounded-md border px-2 transition-colors",
              on
                ? "border-brand bg-brand text-fg-inverse"
                : "border-line-strong bg-surface text-fg-secondary hover:border-fg hover:text-fg",
            )}
          >
            {s}
          </button>
        );
      })}
      {/* Not a <form>: this sits inside the product form, where Enter must add the size only. */}
      <div className="flex">
        <Input
          aria-label="Other size"
          placeholder="Other…"
          value={custom}
          maxLength={20}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            add();
          }}
          className="h-9 w-24 rounded-r-none"
        />
        <button
          type="button"
          aria-label="Add size"
          disabled={!custom.trim()}
          onClick={add}
          className="grid h-9 w-9 place-items-center rounded-r-lg border border-l-0 border-input text-fg-secondary hover:text-fg disabled:opacity-40"
        >
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

const sizeRank = (s: string) => {
  const i = (STANDARD_SIZES as readonly string[]).indexOf(s.toUpperCase());
  return i === -1 ? STANDARD_SIZES.length : i;
};

/** Local (not yet saved) size run: presets + one stock stepper per size, with "set all". */
export function SizeRunEditor({
  value,
  onChange,
}: {
  value: SizeStock[];
  onChange: (v: SizeStock[]) => void;
}) {
  const [bulk, setBulk] = useState("");
  const sorted = (v: SizeStock[]) => [...v].sort((a, b) => sizeRank(a.size) - sizeRank(b.size));
  const toggle = (size: string) =>
    value.some((s) => s.size.toUpperCase() === size.toUpperCase())
      ? onChange(value.filter((s) => s.size.toUpperCase() !== size.toUpperCase()))
      : onChange(sorted([...value, { size, stock: Number(bulk) || 0 }]));
  const total = value.reduce((n, s) => n + s.stock, 0);

  return (
    <div className="space-y-4">
      <SizePresets
        selected={value.map((s) => s.size)}
        onToggle={toggle}
        onAdd={(size) => onChange([...value, { size, stock: Number(bulk) || 0 }])}
      />
      {value.length > 0 && (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
            {value.map((s, i) => (
              <div key={s.size} className="rounded-md border border-line bg-canvas/60 p-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="type-label-l">{s.size}</span>
                  <button
                    type="button"
                    aria-label={`Remove size ${s.size}`}
                    onClick={() => toggle(s.size)}
                    className="text-fg-tertiary hover:text-danger"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <StockStepper
                  label={`${s.size} stock`}
                  value={s.stock}
                  onChange={(n) =>
                    onChange(value.map((x, j) => (j === i ? { ...x, stock: n } : x)))
                  }
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-fg-secondary">
            <span>
              {value.length} size{value.length > 1 ? "s" : ""} · {total} pcs in stock
            </span>
            <span aria-hidden>·</span>
            <label className="flex items-center gap-1.5">
              Set all to
              <Input
                aria-label="Stock for every size"
                inputMode="numeric"
                value={bulk}
                onChange={(e) => setBulk(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-7 w-16 text-center"
              />
            </label>
            <button
              type="button"
              disabled={!bulk}
              onClick={() => onChange(value.map((s) => ({ ...s, stock: Number(bulk) })))}
              className="type-label-m text-fg-brand disabled:opacity-40"
            >
              Apply
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* Preview ------------------------------------------------------------------------------------- */

/** How the product will look as a shop card — updates while the form is filled in. */
export function StoreCardPreview({
  name,
  price,
  category,
  imageUrl,
  sizes,
  customizable,
}: {
  name: string;
  price: number;
  category?: string;
  imageUrl?: string | null;
  sizes: string[];
  customizable: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="relative">
        <ProductThumb url={imageUrl} className="aspect-square" />
        {customizable && (
          <span className="type-label-s absolute top-3 left-3 rounded-full bg-surface px-2 py-1 text-fg-brand">
            3D design
          </span>
        )}
      </div>
      <div className="space-y-1 p-4">
        <p className="type-label-s text-fg-tertiary">{category || "Category"}</p>
        <p className={cn("type-label-l truncate", !name && "text-fg-tertiary")}>
          {name || "Product name"}
        </p>
        <p className="type-body-m tabular-nums">{formatMoney(price, DEFAULT_CURRENCY)}</p>
        {sizes.length > 0 && (
          <p className="truncate pt-1 text-xs text-fg-secondary">{sizes.join(" · ")}</p>
        )}
      </div>
    </div>
  );
}

/* Readiness ----------------------------------------------------------------------------------- */

export function ReadinessList({
  items,
}: {
  items: { key: string; ok: boolean; required: boolean; message: string; href?: string }[];
}) {
  return (
    <ul aria-label="Checklist" className="space-y-2">
      {items.map((i) => (
        <li key={i.key} className="flex items-start gap-2.5">
          <span
            className={cn(
              "mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full",
              i.ok
                ? "bg-success text-fg-inverse"
                : i.required
                  ? "border border-danger text-danger"
                  : "border border-line-strong text-fg-tertiary",
            )}
          >
            {i.ok ? <Check className="size-3" strokeWidth={3} /> : <Circle className="size-1.5" />}
          </span>
          <span className="type-body-s min-w-0">
            {i.href && !i.ok ? (
              <Link href={i.href} className="text-fg-brand hover:underline">
                {i.message}
              </Link>
            ) : (
              <span className={i.ok ? "text-fg" : "text-fg-secondary"}>{i.message}</span>
            )}
            {!i.ok && !i.required && <span className="text-fg-tertiary"> · optional</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export const readinessKey = (id: string) => ["admin", "product", id, "readiness"] as const;

export function useReadiness(id: string) {
  return useQuery<ProductReadinessDto>({
    queryKey: readinessKey(id),
    queryFn: () => adminApi.productReadiness(id),
  });
}
