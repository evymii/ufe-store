"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Plus, RefreshCw, Trash2, XCircle } from "lucide-react";
import type { ProductModelDto } from "@ums/shared";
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
import { cn } from "@/lib/utils";
import {
  EmptyState,
  ErrorState,
  FilePicker,
  PageHeader,
  StatusBadge,
  fmtBytes,
  useAdminMutation,
} from "./common";

const ModelViewer = dynamic(() => import("./model-viewer").then((m) => m.ModelViewer), {
  ssr: false,
  loading: () => <div className="h-full min-h-72 animate-pulse rounded-xl bg-neutral-100" />,
});

export function ModelsPage() {
  const q = useQuery({ queryKey: ["admin", "models"], queryFn: adminApi.models });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const selected = q.data?.find((m) => m.id === selectedId) ?? q.data?.[0] ?? null;

  return (
    <>
      <PageHeader
        title="3D models"
        description="Garment GLBs. Each upload is validated for named meshes, normals, UVs, scale and budget. Replacing a file creates a new version; published configurations keep the version they were published with."
        actions={
          <Button onClick={() => setUploading(true)}>
            <Plus /> Upload GLB
          </Button>
        }
      />
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.length === 0 && (
        <EmptyState>
          No models yet. Upload a garment GLB exported from Blender (Y-up, metres, named meshes such
          as Body, LeftSleeve, Hood).
        </EmptyState>
      )}
      {!!q.data?.length && (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <ul className="space-y-2">
            {q.data.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  className={cn(
                    "w-full rounded-xl border bg-white p-3 text-left",
                    selected?.id === m.id
                      ? "border-neutral-900"
                      : "border-neutral-200 hover:border-neutral-400",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{m.name}</span>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-1 text-[11px] text-neutral-400">
                    v{m.version} · {fmtBytes(m.asset.sizeBytes)} · {m.productCount} products
                  </p>
                </button>
              </li>
            ))}
          </ul>
          {selected && <ModelDetail model={selected} />}
        </div>
      )}
      {uploading && (
        <UploadDialog onClose={() => setUploading(false)} onCreated={(m) => setSelectedId(m.id)} />
      )}
    </>
  );
}

function ModelDetail({ model }: { model: ProductModelDto }) {
  const [hl, setHl] = useState<string | null>(null);
  const replace = useAdminMutation((f: File) => adminApi.replaceModelFile(model.id, f), {
    invalidate: [["admin", "models"]],
    success: (m) => `Uploaded v${m.version} — ${m.status === "VALID" ? "valid" : "has errors"}`,
  });
  const revalidate = useAdminMutation(() => adminApi.revalidateModel(model.id), {
    invalidate: [["admin", "models"]],
    success: "Validation re-run",
  });
  const del = useAdminMutation(() => adminApi.deleteModel(model.id), {
    invalidate: [["admin", "models"]],
    success: "Model archived",
  });
  const v = model.validation;
  const bb = v?.boundingBox;

  return (
    <div className="space-y-4">
      <div className="h-[420px]">
        <ModelViewer
          url={model.asset.url}
          highlight={hl ? [hl] : []}
          showLabels
          onMeshClick={setHl}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border bg-white p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
            {v?.ok ? (
              <CheckCircle2 className="size-4 text-emerald-600" />
            ) : (
              <XCircle className="size-4 text-red-600" />
            )}{" "}
            Validation
          </h3>
          {v?.errors.map((e) => (
            <p key={e} className="flex gap-1.5 text-xs text-red-700">
              <XCircle className="mt-0.5 size-3 shrink-0" />
              {e}
            </p>
          ))}
          {v?.warnings.map((w) => (
            <p key={w} className="flex gap-1.5 text-xs text-amber-700">
              <AlertTriangle className="mt-0.5 size-3 shrink-0" />
              {w}
            </p>
          ))}
          {v?.ok && !v.warnings.length && (
            <p className="text-xs text-neutral-500">No issues found.</p>
          )}
          {v && (
            <dl className="mt-3 grid grid-cols-2 gap-1 text-xs text-neutral-600">
              <dt>Triangles</dt>
              <dd className="tabular-nums">{v.totalTriangles.toLocaleString()}</dd>
              {bb && (
                <>
                  <dt>Size (m)</dt>
                  <dd className="tabular-nums">
                    {(bb.max[0] - bb.min[0]).toFixed(2)} × {(bb.max[1] - bb.min[1]).toFixed(2)} ×{" "}
                    {(bb.max[2] - bb.min[2]).toFixed(2)}
                  </dd>
                </>
              )}
              <dt>Materials</dt>
              <dd>{v.materials.length}</dd>
              <dt>Textures</dt>
              <dd>{v.textures.length}</dd>
              <dt>Extensions</dt>
              <dd className="truncate">{v.extensionsUsed.join(", ") || "none"}</dd>
            </dl>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => revalidate.mutate(undefined)}
              disabled={revalidate.isPending}
            >
              <RefreshCw /> Re-validate
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={model.productCount > 0 || del.isPending}
              title={model.productCount ? "Unassign from products first" : undefined}
              onClick={() => confirm("Archive this model?") && del.mutate(undefined)}
            >
              <Trash2 /> Archive
            </Button>
          </div>
        </section>
        <section className="rounded-xl border bg-white p-4">
          <h3 className="mb-2 text-sm font-medium">Meshes ({v?.meshes.length ?? 0})</h3>
          <ul className="max-h-56 space-y-1 overflow-y-auto text-xs">
            {v?.meshes.map((m) => (
              <li key={m.name}>
                <button
                  type="button"
                  onMouseEnter={() => setHl(m.name)}
                  onClick={() => setHl(m.name)}
                  className={cn(
                    "flex w-full items-center justify-between rounded px-2 py-1 text-left",
                    hl === m.name ? "bg-blue-50" : "hover:bg-neutral-50",
                  )}
                >
                  <code>{m.name}</code>
                  <span className="text-neutral-400">
                    {m.triangles.toLocaleString()} tris {m.hasUVs ? "· UV" : "· no UV"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <FilePicker
              accept=".glb"
              label="Upload new version"
              hint={`Currently v${model.version}`}
              disabled={replace.isPending}
              onFile={(f) => replace.mutate(f)}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function UploadDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (m: ProductModelDto) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const create = useAdminMutation(() => adminApi.createModel(file!, name), {
    invalidate: [["admin", "models"]],
    success: (m) =>
      m.status === "VALID"
        ? "Model uploaded and validated"
        : "Model uploaded — see validation errors",
    onSuccess: (m) => {
      onCreated(m);
      onClose();
    },
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload GLB model</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (file) create.mutate(undefined);
          }}
        >
          <FilePicker
            accept=".glb,model/gltf-binary"
            label="Choose .glb file"
            hint="Max 30 MB · Draco/Meshopt compression supported"
            onFile={(f) => {
              setFile(f);
              if (!name) setName(f.name.replace(/\.glb$/i, ""));
            }}
          />
          <div className="space-y-1.5">
            <Label htmlFor="m-name">Name</Label>
            <Input id="m-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!file || !name || create.isPending}>
              {create.isPending ? "Uploading & validating…" : "Upload"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
