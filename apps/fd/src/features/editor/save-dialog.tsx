"use client";

import { useState } from "react";
import { Globe, Lock } from "lucide-react";
import type { DesignShareChoice } from "@ums/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useEditorStore } from "./state/editor-store";

const S = t.editor.top.saveDialog;

/**
 * Save with a choice of who sees the design: only its owner, or everyone once staff approve it
 * (Загварын галерей). A save without a choice (Ctrl+S) keeps it.
 */
export function SaveDialog({
  open,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (sharing: DesignShareChoice) => Promise<boolean>;
}) {
  const design = useEditorStore((s) => s.design);
  const shared = design.sharing === "PENDING" || design.sharing === "PUBLIC";
  const [choice, setChoice] = useState<DesignShareChoice>(shared ? "PUBLIC" : "PRIVATE");
  const [busy, setBusy] = useState(false);
  const status = design.sharing && design.sharing !== "PRIVATE" ? S.status[design.sharing] : null;

  const options = [
    { value: "PRIVATE", icon: Lock, label: S.private, note: S.privateNote },
    { value: "PUBLIC", icon: Globe, label: S.public, note: S.publicNote },
  ] as const;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setChoice(shared ? "PUBLIC" : "PRIVATE");
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{S.title}</DialogTitle>
          <DialogDescription>{S.lead}</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label={S.title} className="space-y-2">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={choice === o.value}
              onClick={() => setChoice(o.value)}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                choice === o.value ? "border-brand bg-brand-tint" : "border-line hover:bg-canvas",
              )}
            >
              <o.icon
                className={cn(
                  "mt-0.5 size-5 shrink-0",
                  choice === o.value ? "text-fg-brand" : "text-fg-secondary",
                )}
              />
              <span className="space-y-1">
                <span className="type-label-l block">{o.label}</span>
                <span className="type-body-s block text-fg-secondary">{o.note}</span>
              </span>
            </button>
          ))}
        </div>
        {status && <p className="type-body-s text-fg-secondary">{status}</p>}
        {choice === "PUBLIC" && design.inGallery && (
          <p className="type-body-s text-fg-secondary">{S.reReview}</p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {S.cancel}
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await onSave(choice);
              setBusy(false);
              if (ok) onOpenChange(false);
            }}
          >
            {S.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
