"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Columns2, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { ModelOptimizationReport, ProductModelDto } from "@ums/shared";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/api/endpoints";
import { fmtBytes } from "./common";
import { download } from "./print-files";

const NORMALS: Record<string, string> = {
  lossless: "lossless",
  "near-lossless": "near-lossless",
};
const normalLabel = (e: ModelOptimizationReport["webNormalMaps"]) =>
  NORMALS[e] ?? `WebP ${e.slice("webp-".length)}`;

/** Upload progress, then the server-side optimisation (which reports no progress of its own). */
export function UploadProgress({ fraction }: { fraction: number }) {
  const uploading = fraction < 1;
  return (
    <div className="space-y-1.5" role="status" aria-live="polite">
      <div className="h-2 overflow-hidden rounded-full bg-canvas">
        <div
          className={
            uploading ? "h-full bg-brand transition-[width]" : "h-full animate-pulse bg-brand"
          }
          style={{ width: `${Math.round(fraction * 100)}%` }}
        />
      </div>
      <p className="type-body-s text-fg-secondary">
        {uploading
          ? `Uploading… ${Math.round(fraction * 100)}%`
          : "Optimising and validating — large files take a few seconds…"}
      </p>
    </div>
  );
}

/**
 * The lossless master is downloaded into the browser (the archive is private) and handed to the
 * viewer as an object URL, revoked when no longer shown. Not cached once unused: masters are big.
 */
export function useMasterUrl(model: ProductModelDto, enabled: boolean) {
  const q = useQuery({
    queryKey: ["admin", "models", model.id, "master", model.version],
    queryFn: () => adminApi.modelMaster(model.id).then((f) => f.blob),
    enabled: enabled && model.hasMaster,
    gcTime: 0,
    staleTime: Infinity,
  });
  const url = useMemo(() => (q.data ? URL.createObjectURL(q.data) : null), [q.data]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return { url: enabled ? url : null, loading: q.isFetching, error: q.error };
}

/** Original → master → web copy, how the web copy is encoded, and the master's actions. */
export function OptimizationPanel({
  model,
  comparing,
  onCompare,
}: {
  model: ProductModelDto;
  comparing: boolean;
  onCompare: (on: boolean) => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const r = model.optimization;
  if (!r)
    return (
      <section className="rounded-lg border border-line bg-surface p-4">
        <h3 className="type-label-m mb-1">Storage</h3>
        <p className="type-body-s text-fg-secondary">
          Uploaded before automatic optimisation: served as uploaded (
          {fmtBytes(model.asset.sizeBytes)}
          ), no master archived. Upload a new version to optimise it.
        </p>
      </section>
    );

  const saveMaster = async () => {
    setDownloading(true);
    try {
      download(await adminApi.modelMaster(model.id));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  const steps: [string, number, string][] = [
    ["Uploaded", r.originalBytes, "as exported"],
    ["Master", r.masterBytes, "lossless · archived"],
    ["Web copy", r.webBytes, "what customers load"],
  ];
  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <h3 className="type-label-m mb-3">Storage</h3>
      <ol className="flex flex-wrap items-center gap-2">
        {steps.map(([label, bytes, note], i) => (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <ArrowRight aria-hidden className="size-4 text-fg-tertiary" />}
            <div className="rounded-md bg-canvas px-3 py-2">
              <p className="type-body-s text-fg-secondary">{label}</p>
              <p className="type-label-m tabular-nums">{fmtBytes(bytes)}</p>
              <p className="type-body-s text-fg-tertiary">{note}</p>
            </div>
          </li>
        ))}
      </ol>
      <ul className="type-body-s mt-3 space-y-1 text-fg-secondary">
        <li>
          Images {r.texturesBefore} → {r.texturesAfter}
          {r.materialsRemoved > 0 && ` · ${r.materialsRemoved} unused colourway materials removed`}
        </li>
        <li>
          Master: {r.losslessImages} PNG images as lossless WebP — identical pixels, geometry
          untouched.
        </li>
        <li>
          Web copy: colour images WebP {r.webColourQuality}
          {r.normalMapCount > 0 &&
            ` · ${r.normalMapCount} normal maps ${normalLabel(r.webNormalMaps)}`}
          {r.imagesDownscaled > 0 && ` · ${r.imagesDownscaled} images scaled to the 2048 px limit`}
          {r.webLimitBytes !== null && ` · fits the ${fmtBytes(r.webLimitBytes)} storage limit`}
        </li>
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={comparing ? "default" : "outline"}
          aria-pressed={comparing}
          onClick={() => onCompare(!comparing)}
        >
          <Columns2 /> Compare with master
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void saveMaster()}
          disabled={downloading}
        >
          {downloading ? <Loader2 className="animate-spin" /> : <Download />} Download master
        </Button>
      </div>
    </section>
  );
}
