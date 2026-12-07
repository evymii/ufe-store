"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  EDITOR_TOOLS,
  isUvInRegion,
  MAX_ANCHORS_PER_REGION,
  type AdminCustomizationDto,
  type ConfiguredAnchor,
  type CustomizationInput,
  type CustomizationLimits,
  type ElementType,
  type RegionDto,
  type RegionInput,
  type ZoneDto,
  type ZoneInput,
} from "@ums/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { adminApi, type AdminColor } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import {
  ErrorState,
  LoadingState,
  NativeSelect,
  Panel,
  StatusBadge,
  useAdminMutation,
} from "./common";
import { readinessKey } from "./product-parts";
import { ProductWorkspaceHeader, productQueryKeys } from "./product-workspace";
import type { RegionOverlay, UvMarker } from "./model-viewer";

const ModelViewer = dynamic(() => import("./model-viewer").then((m) => m.ModelViewer), {
  ssr: false,
  loading: () => <div className="h-full animate-pulse rounded-xl bg-canvas" />,
});

const REGION_COLORS = ["#4F8CFF", "#F59E0B", "#10B981", "#EC4899", "#8B5CF6", "#06B6D4"];

export function CustomizationPage({ productId }: { productId: string }) {
  const product = useQuery({
    queryKey: ["admin", "product", productId],
    queryFn: () => adminApi.product(productId),
  });
  const draft = useQuery({
    queryKey: ["admin", "customization", productId],
    queryFn: () => adminApi.customization(productId),
  });
  const check = useQuery({
    queryKey: ["admin", "customization", productId, "check"],
    queryFn: () => adminApi.checkCustomization(productId),
  });
  const colors = useQuery({ queryKey: ["admin", "colors"], queryFn: adminApi.colors });
  const [focus, setFocus] = useState<{ meshes: string[]; region?: string } | null>(null);

  if (draft.isError) return <ErrorState error={draft.error} retry={() => draft.refetch()} />;
  if (!draft.data || !product.data || !colors.data) return <LoadingState />;
  const d = draft.data;

  // Preview: zone default colours + region overlays.
  const colorHex = new Map(colors.data.map((c) => [c.id, c.hex]));
  const colorsByMesh: Record<string, string> = {};
  for (const z of d.zones) {
    const hex = z.defaultColorId ? colorHex.get(z.defaultColorId) : undefined;
    if (hex) for (const m of z.meshNames) colorsByMesh[m] = hex;
  }
  const overlays: RegionOverlay[] = d.regions
    .filter((r) => !focus?.region || r.id === focus.region)
    .map((r) => ({
      meshName: r.meshName,
      uvMin: r.uvMin,
      uvMax: r.uvMax,
      color: REGION_COLORS[d.regions.indexOf(r) % REGION_COLORS.length],
    }));

  return (
    <>
      <ProductWorkspaceHeader product={product.data} tab="customize" />
      {product.data.status === "PUBLISHED" && d.releases.length > 0 && (
        <p className="type-body-s -mt-2 mb-5 text-fg-secondary">
          Edits here are a draft until you press Publish.{" "}
          <Link
            href={routes.editor(product.data.slug)}
            target="_blank"
            className="inline-flex items-center gap-1 text-fg-brand hover:underline"
          >
            Open the live editor <ExternalLink className="size-3.5" />
          </Link>
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-6">
          <ModelSection key={JSON.stringify(d.limits)} draft={d} productId={productId} />
          <ZonesSection draft={d} productId={productId} colors={colors.data} onFocus={setFocus} />
          <RegionsSection draft={d} productId={productId} onFocus={setFocus} />
          <AssignmentsSection draft={d} productId={productId} colors={colors.data} />
        </div>
        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          <div className="h-[440px]">
            {d.model ? (
              <ModelViewer
                url={d.model.asset.url}
                colorsByMesh={colorsByMesh}
                highlight={focus?.meshes}
                regions={overlays}
                showLabels
              />
            ) : (
              <div className="grid h-full place-items-center rounded-xl border border-dashed text-sm text-fg-secondary">
                Assign a model to preview
              </div>
            )}
          </div>
          <PublishSection
            draft={d}
            check={check.data}
            productPublished={product.data.status === "PUBLISHED"}
          />
        </div>
      </div>
    </>
  );
}

const invalidations = (productId: string) => [
  ...productQueryKeys(productId),
  readinessKey(productId),
  ["admin", "customization", productId, "check"],
];

function toInput(d: AdminCustomizationDto): CustomizationInput {
  return {
    modelId: d.modelId,
    tools: d.tools,
    limits: d.limits,
    logoIds: d.logoIds,
    fontIds: d.fontIds,
    colorIds: d.colorIds,
  };
}

function useSaveDraft(productId: string) {
  return useAdminMutation(
    (input: CustomizationInput) => adminApi.updateCustomization(productId, input),
    {
      invalidate: invalidations(productId),
      success: "Draft saved",
    },
  );
}

/* Model, tools, limits ------------------------------------------------------------------------ */

function ModelSection({ draft, productId }: { draft: AdminCustomizationDto; productId: string }) {
  const models = useQuery({ queryKey: ["admin", "models"], queryFn: adminApi.models });
  const save = useSaveDraft(productId);
  // Parent remounts this section (key) when the saved limits change.
  const [limits, setLimits] = useState<CustomizationLimits>(draft.limits);

  const num = (v: string) => (v === "" ? 0 : Number(v));
  const rangeInputs = (key: "logoWidthCm" | "textSizeCm", label: string) => (
    <div className="space-y-1.5">
      <Label className="text-xs">{label} (cm): min / default / max</Label>
      <div className="flex gap-1.5">
        {(["min", "default", "max"] as const).map((k) => (
          <Input
            key={k}
            aria-label={`${label} ${k}`}
            type="number"
            step="0.5"
            min={0.5}
            value={limits[key][k]}
            onChange={(e) =>
              setLimits({ ...limits, [key]: { ...limits[key], [k]: num(e.target.value) } })
            }
            className="h-8"
          />
        ))}
      </div>
    </div>
  );
  const limitsValid =
    limits.logoWidthCm.min <= limits.logoWidthCm.default &&
    limits.logoWidthCm.default <= limits.logoWidthCm.max &&
    limits.textSizeCm.min <= limits.textSizeCm.default &&
    limits.textSizeCm.default <= limits.textSizeCm.max;

  return (
    <Panel title="Model, tools & limits">
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="cfg-model">3D model</Label>
          <div className="flex gap-2">
            <NativeSelect
              id="cfg-model"
              value={draft.modelId ?? ""}
              onChange={(e) => save.mutate({ ...toInput(draft), modelId: e.target.value || null })}
            >
              <option value="">— none —</option>
              {models.data
                ?.filter((m) => m.status !== "ARCHIVED")
                .map((m) => (
                  <option key={m.id} value={m.id} disabled={m.status !== "VALID"}>
                    {m.name} (v{m.version}){m.status !== "VALID" ? " — invalid" : ""}
                  </option>
                ))}
            </NativeSelect>
            <Link
              href="/admin/models"
              className={buttonVariants({ variant: "outline", size: "sm" }) + " h-9"}
            >
              Manage
            </Link>
          </div>
          {draft.model && (
            <p className="text-xs text-fg-secondary">Meshes: {draft.model.meshNames.join(", ")}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label>Editor tools</Label>
          <div className="flex flex-wrap gap-4">
            {EDITOR_TOOLS.map((t) => (
              <label key={t} className="flex items-center gap-2 text-sm capitalize">
                <Switch
                  checked={draft.tools[t]}
                  onCheckedChange={(v) =>
                    save.mutate({ ...toInput(draft), tools: { ...draft.tools, [t]: v } })
                  }
                />
                {t}
              </label>
            ))}
          </div>
        </div>

        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (limitsValid) save.mutate({ ...toInput(draft), limits });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="lim-max" className="text-xs">
              Max layers per design
            </Label>
            <Input
              id="lim-max"
              type="number"
              min={0}
              max={50}
              value={limits.maxElements}
              onChange={(e) => setLimits({ ...limits, maxElements: num(e.target.value) })}
              className="h-8"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="lim-len" className="text-xs">
                Max characters
              </Label>
              <Input
                id="lim-len"
                type="number"
                min={1}
                max={200}
                value={limits.maxTextLength}
                onChange={(e) => setLimits({ ...limits, maxTextLength: num(e.target.value) })}
                className="h-8"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lim-lines" className="text-xs">
                Max lines
              </Label>
              <Input
                id="lim-lines"
                type="number"
                min={1}
                max={6}
                value={limits.maxTextLines}
                onChange={(e) => setLimits({ ...limits, maxTextLines: num(e.target.value) })}
                className="h-8"
              />
            </div>
          </div>
          {rangeInputs("logoWidthCm", "Logo width")}
          {rangeInputs("textSizeCm", "Text size")}
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button size="sm" type="submit" disabled={!limitsValid || save.isPending}>
              Save limits
            </Button>
            {!limitsValid && (
              <span className="text-xs text-danger">Each range needs min ≤ default ≤ max.</span>
            )}
          </div>
        </form>
      </div>
    </Panel>
  );
}

/* Assignments --------------------------------------------------------------------------------- */

function ToggleChip({
  on,
  onClick,
  children,
  disabled,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition disabled:opacity-40",
        on ? "border-inverse bg-inverse text-fg-inverse" : "border-line hover:border-line-strong",
      )}
    >
      {children}
    </button>
  );
}

function AssignmentsSection({
  draft,
  productId,
  colors,
}: {
  draft: AdminCustomizationDto;
  productId: string;
  colors: AdminColor[];
}) {
  const logos = useQuery({ queryKey: ["admin", "logos"], queryFn: adminApi.logos });
  const fonts = useQuery({ queryKey: ["admin", "fonts"], queryFn: adminApi.fonts });
  const save = useSaveDraft(productId);
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  return (
    <Panel
      title="Library assignments"
      description="Only published items reach customers; drafts are skipped at publish time with a warning."
    >
      <div className="space-y-5">
        <div className="space-y-2">
          <Label>Logos</Label>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {logos.data?.map((l) => {
              const on = draft.logoIds.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    save.mutate({ ...toInput(draft), logoIds: toggle(draft.logoIds, l.id) })
                  }
                  className={cn(
                    "rounded-lg border p-2 text-left text-[11px]",
                    on
                      ? "border-inverse ring-1 ring-inverse"
                      : "border-line opacity-70 hover:opacity-100",
                  )}
                >
                  <div className="mb-1 grid h-14 place-items-center rounded bg-inverse p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={l.asset.url} alt="" className="size-full object-contain" />
                  </div>
                  <span className="block truncate">{l.name}</span>
                  {l.status !== "PUBLISHED" && (
                    <span className="text-warning">{l.status.toLowerCase()}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="space-y-2">
          <Label>Fonts</Label>
          <div className="flex flex-wrap gap-2">
            {fonts.data?.map((f) => (
              <ToggleChip
                key={f.id}
                on={draft.fontIds.includes(f.id)}
                onClick={() =>
                  save.mutate({ ...toInput(draft), fontIds: toggle(draft.fontIds, f.id) })
                }
              >
                {f.displayName}{" "}
                <span className="opacity-60">
                  {f.family} {f.weight}
                </span>
                {f.status !== "PUBLISHED" && " · draft"}
              </ToggleChip>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <Label>Text & logo tint colours</Label>
          <div className="flex flex-wrap gap-2">
            {colors
              .filter((c) => c.status !== "ARCHIVED")
              .map((c) => (
                <ToggleChip
                  key={c.id}
                  on={draft.colorIds.includes(c.id)}
                  onClick={() =>
                    save.mutate({ ...toInput(draft), colorIds: toggle(draft.colorIds, c.id) })
                  }
                >
                  <span
                    className="size-3 rounded-full ring-1 ring-fg/10"
                    style={{ backgroundColor: c.hex }}
                  />{" "}
                  {c.name}
                </ToggleChip>
              ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}

/* Zones --------------------------------------------------------------------------------------- */

function ZonesSection({
  draft,
  productId,
  colors,
  onFocus,
}: {
  draft: AdminCustomizationDto;
  productId: string;
  colors: AdminColor[];
  onFocus: (f: { meshes: string[] } | null) => void;
}) {
  const [editing, setEditing] = useState<ZoneDto | "new" | null>(null);
  const del = useAdminMutation((zoneId: string) => adminApi.deleteZone(productId, zoneId), {
    invalidate: invalidations(productId),
    success: "Zone deleted",
  });
  const colorById = new Map(colors.map((c) => [c.id, c]));
  const covered = new Set(draft.zones.flatMap((z) => z.meshNames));
  const uncovered = draft.model?.meshNames.filter((m) => !covered.has(m)) ?? [];

  return (
    <Panel
      title="Colour zones"
      description="Garment sections customers can recolour. Each zone maps to one or more meshes in the model."
      action={
        <Button
          size="sm"
          variant="outline"
          disabled={!draft.model}
          onClick={() => setEditing("new")}
        >
          <Plus /> Zone
        </Button>
      }
    >
      {draft.zones.length === 0 && <p className="text-sm text-fg-secondary">No zones yet.</p>}
      <ul className="space-y-2">
        {draft.zones.map((z) => (
          <li
            key={z.id}
            onMouseEnter={() => onFocus({ meshes: z.meshNames })}
            onMouseLeave={() => onFocus(null)}
            className="flex items-center gap-3 rounded-lg border px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {z.label} <code className="ml-1 text-[11px] text-fg-tertiary">{z.key}</code>
              </p>
              <p className="truncate text-xs text-fg-secondary">{z.meshNames.join(", ")}</p>
            </div>
            <div className="flex -space-x-1">
              {z.colorIds.slice(0, 8).map((id) => (
                <span
                  key={id}
                  title={colorById.get(id)?.name}
                  className={cn(
                    "size-5 rounded-full border-2 border-surface ring-1 ring-fg/10",
                    id === z.defaultColorId && "ring-2 ring-inverse",
                  )}
                  style={{ backgroundColor: colorById.get(id)?.hex }}
                />
              ))}
            </div>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Edit zone"
              onClick={() => setEditing(z)}
            >
              <Pencil />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Delete zone"
              onClick={() => confirm(`Delete zone ${z.label}?`) && del.mutate(z.id)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      {uncovered.length > 0 && (
        <p className="mt-3 text-xs text-fg-secondary">
          Meshes without a zone keep their original material: {uncovered.join(", ")}
        </p>
      )}
      {editing && draft.model && (
        <ZoneDialog
          productId={productId}
          zone={editing === "new" ? null : editing}
          meshNames={draft.model.meshNames}
          colors={colors}
          onClose={() => setEditing(null)}
        />
      )}
    </Panel>
  );
}

function ZoneDialog({
  productId,
  zone,
  meshNames,
  colors,
  onClose,
}: {
  productId: string;
  zone: ZoneDto | null;
  meshNames: string[];
  colors: AdminColor[];
  onClose: () => void;
}) {
  const [form, setForm] = useState<ZoneInput>({
    key: zone?.key ?? "",
    label: zone?.label ?? "",
    meshNames: zone?.meshNames ?? [],
    colorIds: zone?.colorIds ?? [],
    defaultColorId: zone?.defaultColorId ?? null,
    sortOrder: zone?.sortOrder ?? 0,
  });
  const save = useAdminMutation(
    (input: ZoneInput) =>
      zone ? adminApi.updateZone(productId, zone.id, input) : adminApi.createZone(productId, input),
    {
      invalidate: invalidations(productId),
      success: "Zone saved",
      onSuccess: onClose,
    },
  );
  const toggle = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  const valid = form.key && form.label && form.meshNames.length > 0 && form.colorIds.length > 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{zone ? "Edit zone" : "New colour zone"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid)
              save.mutate({ ...form, defaultColorId: form.defaultColorId || form.colorIds[0] });
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="z-label">Label</Label>
              <Input
                id="z-label"
                required
                value={form.label}
                onChange={(e) =>
                  setForm({
                    ...form,
                    label: e.target.value,
                    key: zone ? form.key : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, ""),
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="z-key">Key</Label>
              <Input
                id="z-key"
                required
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Meshes</Label>
            <div className="flex flex-wrap gap-2">
              {meshNames.map((m) => (
                <ToggleChip
                  key={m}
                  on={form.meshNames.includes(m)}
                  onClick={() => setForm({ ...form, meshNames: toggle(form.meshNames, m) })}
                >
                  {m}
                </ToggleChip>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Available colours</Label>
            <div className="flex flex-wrap gap-2">
              {colors
                .filter((c) => c.status !== "ARCHIVED")
                .map((c) => (
                  <ToggleChip
                    key={c.id}
                    on={form.colorIds.includes(c.id)}
                    onClick={() =>
                      setForm({
                        ...form,
                        colorIds: toggle(form.colorIds, c.id),
                        defaultColorId:
                          form.defaultColorId === c.id && form.colorIds.includes(c.id)
                            ? null
                            : form.defaultColorId,
                      })
                    }
                  >
                    <span
                      className="size-3 rounded-full ring-1 ring-fg/10"
                      style={{ backgroundColor: c.hex }}
                    />{" "}
                    {c.name}
                  </ToggleChip>
                ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="z-default">Default colour</Label>
            <NativeSelect
              id="z-default"
              value={form.defaultColorId ?? ""}
              onChange={(e) => setForm({ ...form, defaultColorId: e.target.value || null })}
            >
              <option value="">First selected colour</option>
              {form.colorIds.map((id) => (
                <option key={id} value={id}>
                  {colors.find((c) => c.id === id)?.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || save.isPending}>
              Save zone
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* Placement regions --------------------------------------------------------------------------- */

function RegionsSection({
  draft,
  productId,
  onFocus,
}: {
  draft: AdminCustomizationDto;
  productId: string;
  onFocus: (f: { meshes: string[]; region?: string } | null) => void;
}) {
  const [editing, setEditing] = useState<RegionDto | "new" | null>(null);
  const del = useAdminMutation((regionId: string) => adminApi.deleteRegion(productId, regionId), {
    invalidate: invalidations(productId),
    success: "Region deleted",
  });
  return (
    <Panel
      title="Placement regions"
      description="Where logos and text may be placed, as rectangles in the target mesh’s UV space (0–1). Hover to preview on the model."
      action={
        <Button
          size="sm"
          variant="outline"
          disabled={!draft.model}
          onClick={() => setEditing("new")}
        >
          <Plus /> Region
        </Button>
      }
    >
      {draft.regions.length === 0 && (
        <p className="text-sm text-fg-secondary">
          No regions — customers won’t be able to place logos or text.
        </p>
      )}
      <ul className="space-y-2">
        {draft.regions.map((r, i) => (
          <li
            key={r.id}
            onMouseEnter={() => onFocus({ meshes: [r.meshName], region: r.id })}
            onMouseLeave={() => onFocus(null)}
            className="flex items-center gap-3 rounded-lg border px-3 py-2"
          >
            <span
              className="size-3 shrink-0 rounded-sm"
              style={{ backgroundColor: REGION_COLORS[i % REGION_COLORS.length] }}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {r.label} <code className="ml-1 text-[11px] text-fg-tertiary">{r.key}</code>
              </p>
              <p className="text-xs text-fg-secondary">
                {r.meshName} · u {r.uvMin[0]}–{r.uvMax[0]}, v {r.uvMin[1]}–{r.uvMax[1]} ·{" "}
                {r.allowedTypes.join(" + ")} · max {r.maxElements}
              </p>
            </div>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Edit region"
              onClick={() => setEditing(r)}
            >
              <Pencil />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Delete region"
              onClick={() => confirm(`Delete region ${r.label}?`) && del.mutate(r.id)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      {editing && draft.model && (
        <RegionDialog
          productId={productId}
          region={editing === "new" ? null : editing}
          meshNames={draft.model.meshNames}
          modelUrl={draft.model.asset.url}
          onClose={() => setEditing(null)}
        />
      )}
    </Panel>
  );
}

function RegionDialog({
  productId,
  region,
  meshNames,
  modelUrl,
  onClose,
}: {
  productId: string;
  region: RegionDto | null;
  meshNames: string[];
  modelUrl: string;
  onClose: () => void;
}) {
  const [form, setForm] = useState<RegionInput>({
    key: region?.key ?? "",
    label: region?.label ?? "",
    meshName: region?.meshName ?? meshNames[0] ?? "",
    uvMin: region?.uvMin ?? [0.2, 0.4],
    uvMax: region?.uvMax ?? [0.3, 0.8],
    allowedTypes: region?.allowedTypes ?? ["logo", "text"],
    maxElements: region?.maxElements ?? 2,
    sortOrder: region?.sortOrder ?? 0,
    anchors: region?.anchors ?? [],
  });
  /** Index of the spot the next model click repositions (null = a click adds a spot). */
  const [moving, setMoving] = useState<number | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const save = useAdminMutation(
    (input: RegionInput) =>
      region
        ? adminApi.updateRegion(productId, region.id, input)
        : adminApi.createRegion(productId, input),
    {
      invalidate: invalidations(productId),
      success: "Region saved",
      onSuccess: onClose,
    },
  );
  const uvValid =
    [...form.uvMin, ...form.uvMax].every((v) => v >= 0 && v <= 1) &&
    form.uvMin[0] < form.uvMax[0] &&
    form.uvMin[1] < form.uvMax[1];
  const anchorsValid =
    form.anchors.every((a) => a.label.trim() && isUvInRegion(a.uv, form)) &&
    new Set(form.anchors.map((a) => a.key)).size === form.anchors.length;
  const valid = form.key && form.label && form.allowedTypes.length > 0 && uvValid && anchorsValid;
  const setAnchor = (i: number, patch: Partial<ConfiguredAnchor>) =>
    setForm({ ...form, anchors: form.anchors.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  const pickSpot = (meshName: string, raw: [number, number]) => {
    const uv = raw.map((v) => Math.round(v * 1000) / 1000) as [number, number];
    if (meshName !== form.meshName)
      return setPickError(`Click on “${form.meshName}” — that was “${meshName}”.`);
    if (!isUvInRegion(uv, form)) return setPickError("That point is outside the region.");
    setPickError(null);
    if (moving !== null) {
      setAnchor(moving, { uv });
      setMoving(null);
      return;
    }
    if (form.anchors.length >= MAX_ANCHORS_PER_REGION)
      return setPickError(`A region can have up to ${MAX_ANCHORS_PER_REGION} spots.`);
    let n = form.anchors.length + 1;
    while (form.anchors.some((a) => a.key === `spot${n}`)) n++;
    setForm({
      ...form,
      anchors: [...form.anchors, { key: `spot${n}`, label: `Spot ${n}`, uv, widthCm: null }],
    });
  };
  const markers = useMemo<UvMarker[]>(
    () => form.anchors.map((a, i) => ({ meshName: form.meshName, uv: a.uv, active: i === moving })),
    [form.anchors, form.meshName, moving],
  );
  const setUv = (which: "uvMin" | "uvMax", idx: 0 | 1, v: number) => {
    const next = [...form[which]] as [number, number];
    next[idx] = Math.round(v * 1000) / 1000;
    setForm({ ...form, [which]: next });
  };
  const preview = useMemo(
    () => [{ meshName: form.meshName, uvMin: form.uvMin, uvMax: form.uvMax }],
    [form.meshName, form.uvMin, form.uvMax],
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{region ? "Edit placement region" : "New placement region"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-2">
          <form
            id="region-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) save.mutate(form);
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="r-label">Label</Label>
                <Input
                  id="r-label"
                  required
                  value={form.label}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      label: e.target.value,
                      key: region
                        ? form.key
                        : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, ""),
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-key">Key</Label>
                <Input
                  id="r-key"
                  required
                  value={form.key}
                  onChange={(e) => setForm({ ...form, key: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-mesh">Mesh</Label>
              <NativeSelect
                id="r-mesh"
                value={form.meshName}
                onChange={(e) => setForm({ ...form, meshName: e.target.value })}
              >
                {meshNames.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(["uvMin", "uvMax"] as const).map((which) =>
                ([0, 1] as const).map((idx) => (
                  <div key={`${which}${idx}`} className="space-y-1">
                    <Label className="text-xs">
                      {idx === 0 ? "U" : "V"} {which === "uvMin" ? "min" : "max"}{" "}
                      <span className="tabular-nums text-fg-tertiary">
                        {form[which][idx].toFixed(3)}
                      </span>
                    </Label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.005}
                      value={form[which][idx]}
                      onChange={(e) => setUv(which, idx, Number(e.target.value))}
                      className="w-full"
                      aria-label={`${idx === 0 ? "U" : "V"} ${which}`}
                    />
                  </div>
                )),
              )}
            </div>
            {!uvValid && (
              <p className="text-xs text-danger">Min must be less than max, within 0–1.</p>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setForm({ ...form, uvMin: [0, 0], uvMax: [1, 1] })}
            >
              Entire mesh — allow placement anywhere on “{form.meshName}”
            </Button>
            <div className="flex flex-wrap items-center gap-4">
              {(["logo", "text"] as ElementType[]).map((t) => (
                <label key={t} className="flex items-center gap-2 text-sm capitalize">
                  <Switch
                    checked={form.allowedTypes.includes(t)}
                    onCheckedChange={(on) =>
                      setForm({
                        ...form,
                        allowedTypes: on
                          ? [...form.allowedTypes, t]
                          : form.allowedTypes.filter((x) => x !== t),
                      })
                    }
                  />{" "}
                  {t}
                </label>
              ))}
              <div className="flex items-center gap-2 text-sm">
                <Label htmlFor="r-max">Max elements</Label>
                <Input
                  id="r-max"
                  type="number"
                  min={1}
                  max={20}
                  value={form.maxElements}
                  onChange={(e) => setForm({ ...form, maxElements: Number(e.target.value) })}
                  className="h-8 w-16"
                />
              </div>
            </div>
            <fieldset className="space-y-2 border-t border-line pt-4">
              <legend className="text-sm font-medium">Quick placement spots</legend>
              <p className="text-xs text-fg-secondary">
                One-tap positions customers see, e.g. “Зүүн цээж” (left chest) at 9 cm. Click the
                model to add a spot. Without spots the editor offers the region centre.
              </p>
              {form.anchors.map((a, i) => (
                <div key={a.key} className="flex items-center gap-2">
                  <Input
                    aria-label={`Spot ${i + 1} label`}
                    value={a.label}
                    maxLength={40}
                    onChange={(e) => setAnchor(i, { label: e.target.value })}
                    className="h-8 flex-1"
                  />
                  <Input
                    aria-label={`Spot ${i + 1} logo width (cm)`}
                    type="number"
                    min={1}
                    max={100}
                    step={0.5}
                    placeholder="cm"
                    value={a.widthCm ?? ""}
                    onChange={(e) =>
                      setAnchor(i, { widthCm: e.target.value ? Number(e.target.value) : null })
                    }
                    className="h-8 w-20"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant={moving === i ? "default" : "outline"}
                    onClick={() => setMoving(moving === i ? null : i)}
                  >
                    {moving === i ? "Click model…" : "Move"}
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete spot ${a.label}`}
                    onClick={() => {
                      setMoving(null);
                      setForm({ ...form, anchors: form.anchors.filter((_, j) => j !== i) });
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              {pickError && <p className="text-xs text-danger">{pickError}</p>}
              {!anchorsValid && (
                <p className="text-xs text-danger">
                  Every spot needs a label and must lie inside the region.
                </p>
              )}
            </fieldset>
          </form>
          <div className="h-80">
            <ModelViewer
              url={modelUrl}
              highlight={[form.meshName]}
              regions={preview}
              markers={markers}
              onSurfacePick={pickSpot}
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="region-form" disabled={!valid || save.isPending}>
            Save region
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* Publish ------------------------------------------------------------------------------------- */

function PublishSection({
  draft,
  check,
  productPublished,
}: {
  draft: AdminCustomizationDto;
  check?: { ok: boolean; errors: string[]; warnings: string[]; upToDate: boolean };
  productPublished: boolean;
}) {
  const latest = draft.releases[0];
  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Publish</h2>
        {latest ? <StatusBadge status="PUBLISHED" /> : <StatusBadge status="DRAFT" />}
      </div>
      {!check && <p className="text-xs text-fg-secondary">Checking…</p>}
      {check && (
        <div className="space-y-1.5">
          {check.errors.map((e) => (
            <p key={e} className="flex gap-1.5 text-xs text-danger">
              <XCircle className="mt-0.5 size-3 shrink-0" />
              {e}
            </p>
          ))}
          {check.warnings.map((w) => (
            <p key={w} className="flex gap-1.5 text-xs text-warning">
              <AlertTriangle className="mt-0.5 size-3 shrink-0" />
              {w}
            </p>
          ))}
          {check.ok && (
            <p className="flex gap-1.5 text-xs text-success">
              <CheckCircle2 className="mt-0.5 size-3 shrink-0" />
              Ready to publish{check.upToDate ? " — no changes since the live version" : ""}.
            </p>
          )}
        </div>
      )}
      {!productPublished && (
        <p className="mt-3 text-xs text-warning">
          The product itself is a draft; customers will see this configuration once the product is
          published.
        </p>
      )}
      {check?.ok && !check.upToDate && (
        <p className="mt-3 text-xs text-fg-secondary">
          Press <strong>Publish</strong> at the top to release this as version{" "}
          {(latest?.version ?? 0) + 1}.
        </p>
      )}
      {draft.releases.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 text-xs font-medium text-fg-secondary">Release history</h3>
          <ul className="space-y-1 text-xs">
            {draft.releases.slice(0, 8).map((r) => (
              <li key={r.version} className="flex justify-between">
                <span className="font-medium">v{r.version}</span>
                <span className="text-fg-secondary">
                  {new Date(r.publishedAt).toLocaleString()} · {r.publishedBy ?? "system"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
