"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { LogoDto, PublishStatus } from "@ums/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { adminApi } from "@/lib/api/endpoints";
import { cn } from "@/lib/utils";
import {
  EmptyState,
  ErrorState,
  FieldError,
  FilePicker,
  NativeSelect,
  PageHeader,
  StatusBadge,
  fmtBytes,
  useAdminMutation,
} from "./common";

/** Toast text describing where a logo change went live. */
function liveMessage(prefix: string, l: LogoDto) {
  const a = l.autoPublish;
  if (!a) return prefix;
  const parts = [prefix];
  if (a.published.length) parts.push(`Live in the editor for: ${a.published.join(", ")}.`);
  for (const s of a.skipped) parts.push(`${s.product} not updated: ${s.reason}.`);
  return parts.join(" ");
}

const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** Mirrors the server's upload policy so obvious mistakes fail before the upload starts. */
function checkLogoFile(f: File): string | null {
  if (!/\.(svg|png)$/i.test(f.name)) return "Logos must be SVG or PNG files.";
  if (f.size > LOGO_MAX_BYTES) return `${f.name} is ${fmtBytes(f.size)} — the limit is 2 MB.`;
  if (f.size === 0) return `${f.name} is empty.`;
  return null;
}

export function LogosPage() {
  const q = useQuery({ queryKey: ["admin", "logos"], queryFn: adminApi.logos });
  const [editing, setEditing] = useState<LogoDto | "new" | null>(null);
  const del = useAdminMutation((id: string) => adminApi.deleteLogo(id), {
    invalidate: [["admin", "logos"]],
    success: "Logo archived and removed from the editor",
  });

  return (
    <>
      <PageHeader
        title="Logos"
        description="Official marks customers can place. SVG (preferred) or PNG, max 2 MB. Uploads go live automatically on every customisable product. Mark single-colour artwork drawn in white as tintable to offer colours."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Upload logo
          </Button>
        }
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.length === 0 && (
        <EmptyState>
          No logos yet. Upload the university’s official marks to get started.
        </EmptyState>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {q.data?.map((l) => (
          <div key={l.id} className="overflow-hidden rounded-xl border bg-white">
            <div className="grid h-32 place-items-center bg-neutral-800 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.asset.url} alt={l.name} className="size-full object-contain" />
            </div>
            <div className="space-y-1.5 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium">{l.name}</p>
                <StatusBadge status={l.status} />
              </div>
              <p className="text-[11px] text-neutral-400">
                {l.asset.mimeType === "image/svg+xml" ? "SVG" : "PNG"} ·{" "}
                {fmtBytes(l.asset.sizeBytes)} ·{" "}
                {l.tintable ? `tintable (${l.colorIds.length})` : "full colour"} · {l.productCount}{" "}
                products
              </p>
              {(l.status !== "PUBLISHED" || l.productCount === 0) && (
                <p className="text-[11px] leading-snug text-amber-700">
                  {l.status !== "PUBLISHED"
                    ? "Not visible to customers — set its status to Published."
                    : "Not on any product — add it under Customisation."}
                </p>
              )}
              <div className="flex justify-end">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Edit"
                  onClick={() => setEditing(l)}
                >
                  <Pencil />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Archive"
                  onClick={() =>
                    confirm(
                      `Archive ${l.name}? Existing designs keep it; it will be removed from product drafts.`,
                    ) && del.mutate(l.id)
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {editing === "new" && <NewLogoDialog onClose={() => setEditing(null)} />}
      {editing && editing !== "new" && (
        // Read the live row so the preview refreshes after the artwork is replaced.
        <EditLogoDialog
          logo={q.data?.find((l) => l.id === editing.id) ?? editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function NewLogoDialog({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tintable, setTintable] = useState(false);
  const create = useAdminMutation(
    () => adminApi.createLogo(file!, { name, description, tintable }),
    {
      invalidate: [["admin", "logos"]],
      success: (l) =>
        liveMessage(
          l.status === "PUBLISHED"
            ? "Logo uploaded."
            : "Logo uploaded as draft (no published colours to tint with).",
          l,
        ),
      onSuccess: onClose,
    },
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload logo</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (file && name.trim() && !create.isPending) create.mutate(undefined);
          }}
        >
          <FilePicker
            accept=".svg,.png,image/svg+xml,image/png"
            label="Choose SVG or PNG"
            disabled={create.isPending}
            onFile={(f) => {
              const err = checkLogoFile(f);
              setFileError(err);
              setFile(err ? null : f);
              if (!err && !name.trim()) setName(f.name.replace(/\.[^.]+$/, "").slice(0, 80));
            }}
          />
          <FieldError message={fileError ?? undefined} />
          <div className="space-y-1.5">
            <Label htmlFor="l-name">Name</Label>
            <Input
              id="l-name"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="l-desc">Description</Label>
            <Textarea
              id="l-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={tintable} onCheckedChange={setTintable} /> Single-colour (tintable)
            artwork
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!file || !name.trim() || create.isPending}>
              {create.isPending ? "Uploading…" : "Upload"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditLogoDialog({ logo, onClose }: { logo: LogoDto; onClose: () => void }) {
  const colors = useQuery({ queryKey: ["admin", "colors"], queryFn: adminApi.colors });
  const [name, setName] = useState(logo.name);
  const [description, setDescription] = useState(logo.description ?? "");
  const [tintable, setTintable] = useState(logo.tintable);
  const [status, setStatus] = useState<PublishStatus>(logo.status);
  const [colorIds, setColorIds] = useState<string[]>(logo.colorIds);
  const save = useAdminMutation(
    () => adminApi.updateLogo(logo.id, { name, description, tintable, status, colorIds }),
    {
      invalidate: [["admin", "logos"]],
      success: (l) => liveMessage("Logo saved.", l),
      onSuccess: onClose,
    },
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const tintBlocksPublish = tintable && status === "PUBLISHED" && colorIds.length === 0;
  const replace = useAdminMutation((f: File) => adminApi.replaceLogoFile(logo.id, f), {
    invalidate: [["admin", "logos"]],
    success: (l) => liveMessage("Artwork replaced (existing designs keep the previous file).", l),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit logo</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!tintBlocksPublish && !save.isPending) save.mutate(undefined);
          }}
        >
          <div className="flex items-center gap-4">
            <div className="grid size-20 shrink-0 place-items-center rounded-lg bg-neutral-800 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo.asset.url} alt="" className="size-full object-contain" />
            </div>
            <div className="flex-1">
              <FilePicker
                accept=".svg,.png"
                label="Replace artwork"
                hint="Creates a new file version"
                disabled={replace.isPending}
                onFile={(f) => {
                  const err = checkLogoFile(f);
                  setFileError(err);
                  if (!err) replace.mutate(f);
                }}
              />
              <FieldError message={fileError ?? undefined} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="el-name">Name</Label>
            <Input
              id="el-name"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="el-desc">Description</Label>
            <Textarea
              id="el-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="el-status">Status</Label>
            <NativeSelect
              id="el-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as PublishStatus)}
            >
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="ARCHIVED">Archived</option>
            </NativeSelect>
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={tintable} onCheckedChange={setTintable} /> Single-colour (tintable)
          </label>
          {tintable && (
            <div className="space-y-2">
              <Label>Permitted tint colours</Label>
              <div className="flex flex-wrap gap-2">
                {colors.data
                  ?.filter((c) => c.status !== "ARCHIVED" || colorIds.includes(c.id))
                  .map((c) => {
                    const on = colorIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setColorIds(on ? colorIds.filter((x) => x !== c.id) : [...colorIds, c.id])
                        }
                        className={cn(
                          "flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs",
                          on
                            ? "border-neutral-900 bg-neutral-900 text-white"
                            : "border-neutral-200",
                        )}
                      >
                        <span
                          className="size-3 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: c.hex }}
                        />{" "}
                        {c.name}
                      </button>
                    );
                  })}
              </div>
              {tintBlocksPublish && (
                <FieldError message="Choose at least one colour before publishing a tintable logo." />
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={save.isPending || replace.isPending || !name.trim() || tintBlocksPublish}
            >
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
