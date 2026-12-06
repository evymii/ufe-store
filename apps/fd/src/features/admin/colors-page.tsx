"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { ColorInput, PublishStatus } from "@ums/shared";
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
import { adminApi, type AdminColor } from "@/lib/api/endpoints";
import {
  EmptyState,
  ErrorState,
  NativeSelect,
  PageHeader,
  StatusBadge,
  useAdminMutation,
} from "./common";

export function ColorsPage() {
  const q = useQuery({ queryKey: ["admin", "colors"], queryFn: adminApi.colors });
  const [editing, setEditing] = useState<AdminColor | "new" | null>(null);
  const del = useAdminMutation((id: string) => adminApi.deleteColor(id), {
    invalidate: [["admin", "colors"]],
    success: "Colour removed",
  });

  return (
    <>
      <PageHeader
        title="Colours"
        description="The master palette. Assign colours to product zones, text and logo tints on each product’s customisation page. Removing a colour never alters published configurations or saved designs."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> New colour
          </Button>
        }
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.length === 0 && <EmptyState>No colours yet.</EmptyState>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {q.data?.map((c) => (
          <div key={c.id} className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="h-20" style={{ backgroundColor: c.hex }} />
            <div className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-medium">{c.name}</p>
                <StatusBadge status={c.status} />
              </div>
              <p className="font-mono text-xs text-fg-secondary">{c.hex}</p>
              <p className="text-[11px] text-fg-tertiary">
                {c.usage.products} products · {c.usage.zones} zones · {c.usage.logos} logos
              </p>
              <div className="flex justify-end">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Edit"
                  onClick={() => setEditing(c)}
                >
                  <Pencil />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Delete"
                  onClick={() =>
                    confirm(
                      `Remove ${c.name}? It will be unassigned from drafts; published configurations keep it until republished.`,
                    ) && del.mutate(c.id)
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <ColorDialog color={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

function ColorDialog({ color, onClose }: { color: AdminColor | null; onClose: () => void }) {
  const [form, setForm] = useState<ColorInput>({
    name: color?.name ?? "",
    hex: color?.hex ?? "#14213D",
    status: color?.status ?? "PUBLISHED",
  });
  const valid = /^#[0-9a-fA-F]{6}$/.test(form.hex);
  const save = useAdminMutation(
    (input: ColorInput) =>
      color ? adminApi.updateColor(color.id, input) : adminApi.createColor(input),
    {
      invalidate: [["admin", "colors"]],
      success: "Colour saved",
      onSuccess: onClose,
    },
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{color ? "Edit colour" : "New colour"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) save.mutate(form);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="col-name">Name</Label>
            <Input
              id="col-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="col-hex">HEX</Label>
            <div className="flex gap-2">
              <input
                type="color"
                aria-label="Pick colour"
                value={valid ? form.hex : "#000000"}
                onChange={(e) => setForm({ ...form, hex: e.target.value.toUpperCase() })}
                className="h-9 w-12 rounded border"
              />
              <Input
                id="col-hex"
                value={form.hex}
                onChange={(e) => setForm({ ...form, hex: e.target.value })}
                aria-invalid={!valid}
                className="font-mono"
              />
            </div>
            {!valid && <p className="text-xs text-danger">Use a 6-digit hex like #1A2B3C</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="col-status">Status</Label>
            <NativeSelect
              id="col-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as PublishStatus })}
            >
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </NativeSelect>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
