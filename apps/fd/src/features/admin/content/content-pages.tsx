"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ExternalLink, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  homeSectionSchemas,
  type AdminHomeSectionDto,
  type HomeSectionKey,
  type SiteImageDto,
} from "@ums/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { adminApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  EmptyState,
  ErrorState,
  FieldError,
  FilePicker,
  LoadingState,
  NativeSelect,
  PageHeader,
  Panel,
  errorText,
  useAdminMutation,
} from "../common";
import { CONTENT_SECTIONS, contentSection, type ContentField } from "./section-fields";

const QUERY_KEY = ["admin", "content", "home"] as const;
const useHomeContent = () => useQuery({ queryKey: QUERY_KEY, queryFn: adminApi.homeContent });

const updated = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : null;

function SourceBadge({ custom }: { custom: boolean }) {
  return custom ? <Badge>Edited</Badge> : <Badge variant="outline">Default</Badge>;
}

/* Overview ------------------------------------------------------------------------------------ */

/** Admin › Content: every Home section, whether it was edited, and a link to edit it. */
export function ContentOverviewPage() {
  const q = useHomeContent();
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <LoadingState />;
  const data = q.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Content"
        description="Text and photos of each Home section. Sections you have not edited show the launch content; resetting a section brings it back."
        actions={
          <Link
            href={routes.home()}
            target="_blank"
            className={buttonVariants({ variant: "outline" })}
          >
            <ExternalLink /> View Home
          </Link>
        }
      />
      <Panel>
        <ul className="divide-y divide-line">
          {CONTENT_SECTIONS.map((s) => {
            const state = data[s.key];
            return (
              <li
                key={s.key}
                className="flex flex-wrap items-center gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="type-label-l text-fg">{s.title}</span>
                    <SourceBadge custom={state.custom} />
                  </div>
                  <p className="type-body-s text-fg-secondary">{s.description}</p>
                  {state.updatedAt && (
                    <p className="text-xs text-fg-tertiary">Edited {updated(state.updatedAt)}</p>
                  )}
                </div>
                <Link
                  href={routes.adminContent(s.key)}
                  aria-label={`Edit ${s.title}`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  Edit
                </Link>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

/* Section editor ------------------------------------------------------------------------------ */

type Path = (string | number)[];
type Json = Record<string, unknown> | unknown[] | string | number | boolean | null | undefined;

const getIn = (v: unknown, path: Path): unknown =>
  path.reduce<unknown>((o, k) => (o as Record<string | number, unknown> | undefined)?.[k], v);

function setIn(v: unknown, path: Path, x: unknown): unknown {
  if (path.length === 0) return x;
  const [head, ...rest] = path;
  if (Array.isArray(v)) return v.map((e, i) => (i === head ? setIn(e, rest, x) : e));
  const obj = (v ?? {}) as Record<string, unknown>;
  return { ...obj, [head!]: setIn(obj[head as string], rest, x) };
}

const pathKey = (path: Path) => path.join(".");

export function ContentSectionPage({ section }: { section: string }) {
  const meta = contentSection(section);
  const q = useHomeContent();
  if (!meta)
    return (
      <EmptyState
        action={
          <Link href={routes.adminContent()} className={buttonVariants({ variant: "outline" })}>
            All sections
          </Link>
        }
      >
        No such section. Pick one from Content.
      </EmptyState>
    );
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <LoadingState />;
  const state = q.data[meta.key] as AdminHomeSectionDto;
  // A save or reset remounts the form with what the server now holds.
  return <SectionForm key={`${meta.key}-${state.updatedAt ?? "default"}`} state={state} />;
}

function SectionForm({ state }: { state: AdminHomeSectionDto }) {
  const meta = contentSection(state.key)!;
  const [value, setValue] = useState<unknown>(state.content);
  const dirty = JSON.stringify(value) !== JSON.stringify(state.content);
  const parsed = homeSectionSchemas[state.key].safeParse(value);
  const errors = new Map<string, string>();
  if (!parsed.success)
    for (const issue of parsed.error.issues) {
      const k = pathKey(issue.path as Path);
      if (!errors.has(k)) errors.set(k, issue.message);
    }

  const save = useAdminMutation(
    () =>
      adminApi.updateHomeSection(
        state.key as HomeSectionKey,
        value as Parameters<typeof adminApi.updateHomeSection>[1],
      ),
    { invalidate: [[...QUERY_KEY]], success: `${meta.title} saved — live on Home` },
  );
  const reset = useAdminMutation(() => adminApi.resetHomeSection(state.key), {
    invalidate: [[...QUERY_KEY]],
    success: `${meta.title} reset to the default`,
  });

  const onChange = (path: Path, x: unknown) => setValue((v: unknown) => setIn(v, path, x));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link
            href={routes.adminContent()}
            className="type-label-m text-fg-secondary hover:text-fg"
          >
            ← Content
          </Link>
        }
        title={meta.title}
        description={meta.description}
        actions={
          <div className="flex items-center gap-2">
            <SourceBadge custom={state.custom} />
            {state.custom && (
              <Button
                variant="outline"
                disabled={reset.isPending}
                onClick={() => {
                  if (window.confirm(`Reset ${meta.title} to the launch content?`)) reset.mutate();
                }}
              >
                <RotateCcw /> Reset to default
              </Button>
            )}
          </div>
        }
      />
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed.success && dirty) save.mutate();
        }}
      >
        <Panel>
          <div className="space-y-5">
            {meta.fields.map((f) => (
              <FieldView
                key={f.key}
                field={f}
                path={[f.key]}
                value={getIn(value, [f.key])}
                onChange={onChange}
                errors={errors}
              />
            ))}
          </div>
        </Panel>
        <div className="sticky bottom-4 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3 shadow-lg">
          <Button type="submit" disabled={!dirty || !parsed.success || save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={!dirty || save.isPending}
            onClick={() => setValue(state.content)}
          >
            Discard changes
          </Button>
          <span className="type-body-s text-fg-secondary">
            {!parsed.success
              ? `${errors.size} field${errors.size > 1 ? "s" : ""} to fix`
              : dirty
                ? "Unsaved changes"
                : state.updatedAt
                  ? `Saved ${updated(state.updatedAt)}`
                  : "Showing the default"}
          </span>
        </div>
      </form>
    </div>
  );
}

function FieldView({
  field: f,
  path,
  value,
  onChange,
  errors,
}: {
  field: ContentField;
  path: Path;
  value: unknown;
  onChange: (path: Path, x: unknown) => void;
  errors: Map<string, string>;
}) {
  const id = `c-${pathKey(path)}`;
  const error = errors.get(pathKey(path));
  switch (f.kind) {
    case "text":
      return (
        <div className="space-y-1.5">
          <label htmlFor={id} className="type-label-m block">
            {f.label}
            {f.optional && <span className="ml-1 text-fg-tertiary">(optional)</span>}
          </label>
          {f.multiline ? (
            <Textarea
              id={id}
              rows={3}
              value={String(value ?? "")}
              aria-invalid={!!error}
              onChange={(e) => onChange(path, e.target.value)}
            />
          ) : (
            <Input
              id={id}
              value={String(value ?? "")}
              aria-invalid={!!error}
              onChange={(e) => onChange(path, e.target.value)}
            />
          )}
          {error ? (
            <FieldError message={error} />
          ) : (
            f.hint && <p className="text-xs text-fg-tertiary">{f.hint}</p>
          )}
        </div>
      );
    case "image":
      return (
        <ImageField
          id={id}
          label={f.label}
          hint={f.hint}
          value={value as SiteImageDto}
          error={error}
          onChange={(x) => onChange(path, x)}
        />
      );
    case "card":
      return (
        <CardKeyField
          id={id}
          label={f.label}
          value={String(value ?? "")}
          error={error}
          onChange={(x) => onChange(path, x)}
        />
      );
    case "texts": {
      const items = (value as string[] | undefined) ?? [];
      return (
        <fieldset className="space-y-2">
          <legend className="type-label-m mb-1.5">{f.label}</legend>
          {items.map((item, i) => (
            <div key={i} className="flex items-start gap-2">
              {f.multiline ? (
                <Textarea
                  aria-label={`${f.itemLabel} ${i + 1}`}
                  rows={3}
                  value={item}
                  aria-invalid={errors.has(pathKey([...path, i]))}
                  onChange={(e) => onChange([...path, i], e.target.value)}
                />
              ) : (
                <Input
                  aria-label={`${f.itemLabel} ${i + 1}`}
                  value={item}
                  aria-invalid={errors.has(pathKey([...path, i]))}
                  onChange={(e) => onChange([...path, i], e.target.value)}
                />
              )}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove ${f.itemLabel.toLowerCase()} ${i + 1}`}
                disabled={items.length <= f.min}
                onClick={() =>
                  onChange(
                    path,
                    items.filter((_, j) => j !== i),
                  )
                }
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <FieldError message={error} />
          {items.length < f.max && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(path, [...items, ""])}
            >
              <Plus /> Add {f.itemLabel.toLowerCase()}
            </Button>
          )}
        </fieldset>
      );
    }
    case "list": {
      const items = (value as unknown[] | undefined) ?? [];
      const fixed = f.min === f.max;
      const move = (i: number, d: -1 | 1) => {
        const next = [...items];
        [next[i], next[i + d]] = [next[i + d], next[i]];
        onChange(path, next);
      };
      return (
        <fieldset className="space-y-3">
          <legend className="type-label-m mb-1.5">
            {f.label}
            {!fixed && (
              <span className="ml-2 text-xs text-fg-tertiary">
                {f.min}–{f.max}
              </span>
            )}
          </legend>
          {items.map((item, i) => (
            <div key={i} className="space-y-4 rounded-lg border border-line p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="type-label-s text-fg-secondary uppercase">
                  {f.itemLabel} {i + 1}
                </span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Move ${f.itemLabel.toLowerCase()} ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Move ${f.itemLabel.toLowerCase()} ${i + 1} down`}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  {!fixed && (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Remove ${f.itemLabel.toLowerCase()} ${i + 1}`}
                      disabled={items.length <= f.min}
                      onClick={() =>
                        onChange(
                          path,
                          items.filter((_, j) => j !== i),
                        )
                      }
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {f.fields.map((sub) => (
                  <div
                    key={sub.key}
                    className={sub.kind === "text" && sub.multiline ? "md:col-span-2" : undefined}
                  >
                    <FieldView
                      field={sub}
                      path={[...path, i, sub.key]}
                      value={getIn(item, [sub.key])}
                      onChange={onChange}
                      errors={errors}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
          <FieldError message={error} />
          {!fixed && items.length < f.max && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(path, [...items, structuredClone(f.template()) as Json])}
            >
              <Plus /> Add {f.itemLabel.toLowerCase()}
            </Button>
          )}
        </fieldset>
      );
    }
  }
}

/** A photo slot: preview, replace by upload, alt text. */
function ImageField({
  id,
  label,
  hint,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: SiteImageDto | undefined;
  error?: string;
  onChange: (x: SiteImageDto) => void;
}) {
  const upload = useMutation({
    mutationFn: adminApi.uploadContentImage,
    onSuccess: (img) => onChange({ ...img, alt: value?.alt ?? "" }),
    onError: (err) => toast.error(errorText(err), { duration: 8000 }),
  });
  return (
    <div className="space-y-2">
      <span className="type-label-m block">{label}</span>
      <div className="flex gap-3">
        <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-canvas">
          {value?.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value.url} alt="" className="size-full object-contain" />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <FilePicker
            accept="image/png,image/jpeg,image/webp"
            label={upload.isPending ? "Uploading…" : "Replace photo"}
            hint={hint}
            disabled={upload.isPending}
            onFile={(file) => upload.mutate(file)}
            className="p-3"
          />
          {value && (
            <p className="text-xs text-fg-tertiary">
              {value.stock ? "Launch photo" : "Uploaded"} · {value.width} × {value.height} px
            </p>
          )}
        </div>
      </div>
      <Input
        id={`${id}-alt`}
        aria-label={`${label}: description for screen readers`}
        placeholder="Description for screen readers (optional)"
        value={value?.alt ?? ""}
        onChange={(e) => value && onChange({ ...value, alt: e.target.value })}
      />
      <FieldError message={error} />
    </div>
  );
}

/** Which collection card a photo belongs to: a category, or the featured product card. */
function CardKeyField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (x: string) => void;
}) {
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: adminApi.categories });
  const known = new Set((categories.data ?? []).map((c) => c.slug));
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="type-label-m block">
        {label}
      </label>
      <NativeSelect
        id={id}
        value={value}
        aria-invalid={!!error}
        onChange={(e) => onChange(e.target.value)}
        className={cn("h-10")}
      >
        <option value="">Choose…</option>
        <option value="featured">Featured product</option>
        {(categories.data ?? []).map((c) => (
          <option key={c.id} value={c.slug}>
            {c.name}
          </option>
        ))}
        {value && value !== "featured" && !known.has(value) && (
          <option value={value}>{value} (no such category)</option>
        )}
      </NativeSelect>
      <FieldError message={error} />
    </div>
  );
}
