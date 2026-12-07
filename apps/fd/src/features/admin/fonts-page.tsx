"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { FontDto, PublishStatus } from "@ums/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { adminApi } from "@/lib/api/endpoints";
import {
  EmptyState,
  ErrorState,
  FilePicker,
  NativeSelect,
  PageHeader,
  StatusBadge,
  fmtBytes,
  useAdminMutation,
} from "./common";

/** Registers the font file so the preview renders in the real typeface. */
function useFontPreview(font: FontDto) {
  const family = `admin-preview-${font.id}-${font.asset.id}`;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const face = new FontFace(family, `url(${JSON.stringify(font.asset.url)})`, {
      weight: String(font.weight),
      style: font.style,
    });
    face
      .load()
      .then((f) => {
        document.fonts.add(f);
        setReady(true);
      })
      .catch(() => setReady(false));
  }, [family, font.asset.url, font.weight, font.style]);
  return ready ? family : undefined;
}

function FontRow({
  font,
  onEdit,
  onDelete,
}: {
  font: FontDto;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const family = useFontPreview(font);
  return (
    <div className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4">
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-2xl"
          style={{ fontFamily: family, fontWeight: font.weight, fontStyle: font.style }}
        >
          Northbridge 1891 — Class of ’27
        </p>
        <p className="mt-1 text-xs text-fg-secondary">
          <span className="font-medium text-fg">{font.displayName}</span> · {font.family}{" "}
          {font.weight}
          {font.style === "italic" ? " italic" : ""} · {fmtBytes(font.asset.sizeBytes)}
          {font.licenseNote ? ` · ${font.licenseNote}` : ""}
        </p>
      </div>
      <StatusBadge status={font.status} />
      <Button size="icon-sm" variant="ghost" aria-label="Edit" onClick={onEdit}>
        <Pencil />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label="Archive" onClick={onDelete}>
        <Trash2 />
      </Button>
    </div>
  );
}

export function FontsPage() {
  const q = useQuery({ queryKey: ["admin", "fonts"], queryFn: adminApi.fonts });
  const [editing, setEditing] = useState<FontDto | "new" | null>(null);
  const del = useAdminMutation((id: string) => adminApi.deleteFont(id), {
    invalidate: [["admin", "fonts"]],
    success: "Font archived",
  });
  return (
    <>
      <PageHeader
        title="Fonts"
        description="Licensed typefaces customers can use for lettering. WOFF2 preferred (also WOFF/TTF/OTF), max 2 MB. Confirm the licence permits embedding and print."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Upload font
          </Button>
        }
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.length === 0 && <EmptyState>No fonts yet.</EmptyState>}
      <div className="space-y-2">
        {q.data?.map((f) => (
          <FontRow
            key={f.id}
            font={f}
            onEdit={() => setEditing(f)}
            onDelete={() => confirm(`Archive ${f.displayName}?`) && del.mutate(f.id)}
          />
        ))}
      </div>
      {editing && (
        <FontDialog font={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

function FontDialog({ font, onClose }: { font: FontDto | null; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [family, setFamily] = useState(font?.family ?? "");
  const [displayName, setDisplayName] = useState(font?.displayName ?? "");
  const [weight, setWeight] = useState(font?.weight ?? 400);
  const [style, setStyle] = useState<"normal" | "italic">(font?.style ?? "normal");
  const [licenseNote, setLicenseNote] = useState(font?.licenseNote ?? "");
  const [status, setStatus] = useState<PublishStatus>(font?.status ?? "DRAFT");
  const save = useAdminMutation(
    async () => {
      if (!font)
        return adminApi.createFont(file!, { family, displayName, weight, style, licenseNote });
      if (file) await adminApi.replaceFontFile(font.id, file);
      return adminApi.updateFont(font.id, {
        family,
        displayName,
        weight,
        style,
        licenseNote,
        status,
      });
    },
    {
      invalidate: [["admin", "fonts"]],
      success: font ? "Font saved" : "Font uploaded as draft",
      onSuccess: onClose,
    },
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{font ? "Edit font" : "Upload font"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(undefined);
          }}
        >
          <FilePicker
            accept=".woff2,.woff,.ttf,.otf"
            label={font ? "Replace font file" : "Choose font file"}
            onFile={setFile}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="f-family">Family</Label>
              <Input
                id="f-family"
                required
                value={family}
                onChange={(e) => setFamily(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-display">Display name</Label>
              <Input
                id="f-display"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-weight">Weight</Label>
              <NativeSelect
                id="f-weight"
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
              >
                {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-style">Style</Label>
              <NativeSelect
                id="f-style"
                value={style}
                onChange={(e) => setStyle(e.target.value as "normal" | "italic")}
              >
                <option value="normal">Normal</option>
                <option value="italic">Italic</option>
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-lic">Licence note</Label>
            <Input
              id="f-lic"
              value={licenseNote}
              onChange={(e) => setLicenseNote(e.target.value)}
              placeholder="e.g. SIL OFL 1.1"
            />
          </div>
          {font && (
            <div className="space-y-1.5">
              <Label htmlFor="f-status">Status</Label>
              <NativeSelect
                id="f-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as PublishStatus)}
              >
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </NativeSelect>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={(!font && !file) || !family || !displayName || save.isPending}
            >
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
