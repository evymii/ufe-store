"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import type { DesignDocument } from "@ums/shared";
import { Button } from "@/components/ui/button";
import { storeApi } from "@/lib/api/endpoints";
import { download, PRINT_DPI, printableElements, renderPrintFile } from "./print-files";

/** Buttons that render each printed element of an ordered design as a 300 DPI PNG. */
export function PrintFilesPanel({
  doc,
  productId,
  prefix,
}: {
  doc: DesignDocument;
  productId: string;
  prefix: string;
}) {
  // Published configuration versions are immutable: exactly what the buyer designed against.
  const config = useQuery({
    queryKey: ["configuration", productId, doc.configVersion],
    queryFn: () => storeApi.configuration(productId, doc.configVersion),
    staleTime: Infinity,
  });
  const [busy, setBusy] = useState<number | "all" | null>(null);
  const items = printableElements(doc);
  if (!items.length) return null;

  const run = async (which: number | "all") => {
    if (!config.data) return;
    setBusy(which);
    try {
      for (const { el, index } of items.filter((x) => which === "all" || x.index === which)) {
        const file = await renderPrintFile(el, index, config.data, prefix);
        download(file);
        if (file.upscaled)
          toast.warning(
            `${file.fileName}: the uploaded artwork is smaller than ${PRINT_DPI} DPI at this size and was enlarged — upload a larger PNG or an SVG for a sharp print.`,
          );
      }
    } catch (e) {
      toast.error(`Could not render the print file: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const label = (i: (typeof items)[number]) => {
    const { el } = i;
    if (el.type === "text") return `“${el.text.replace(/\n/g, " ")}”`;
    return config.data?.logos.find((l) => l.id === el.logoId)?.name ?? "Logo";
  };

  return (
    <div className="mt-3 space-y-2 border-t border-brand/20 pt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">Print files · transparent PNG, {PRINT_DPI} DPI, real size</p>
        <Button
          size="xs"
          variant="outline"
          disabled={!config.data || busy !== null}
          onClick={() => void run("all")}
        >
          {busy === "all" ? <Loader2 className="animate-spin" /> : <Download />} All
        </Button>
      </div>
      {config.isError && (
        <p className="text-danger">Configuration v{doc.configVersion} not found.</p>
      )}
      <ul className="flex flex-wrap gap-2">
        {items.map((i) => (
          <li key={i.el.id}>
            <Button
              size="xs"
              variant="outline"
              disabled={!config.data || busy !== null}
              onClick={() => void run(i.index)}
            >
              {busy === i.index ? <Loader2 className="animate-spin" /> : <Download />}
              {i.index + 1}. {label(i)}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
