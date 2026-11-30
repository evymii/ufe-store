"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import type { PublishStatus } from "@ums/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api/client";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-neutral-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  PUBLISHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  VALID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DRAFT: "bg-amber-50 text-amber-800 border-amber-200",
  UPLOADED: "bg-amber-50 text-amber-800 border-amber-200",
  INVALID: "bg-red-50 text-red-700 border-red-200",
  ARCHIVED: "bg-neutral-100 text-neutral-500 border-neutral-200",
};

export function StatusBadge({ status }: { status: PublishStatus | string }) {
  return (
    <Badge variant="outline" className={cn("font-medium", STATUS_STYLES[status])}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}

export function errorText(err: unknown) {
  if (err instanceof ApiError) {
    const lines = err.detailLines;
    return lines.length ? `${err.message}: ${lines.join("; ")}` : err.message;
  }
  return (err as Error)?.message ?? "Something went wrong";
}

/** Mutation with toast feedback and cache invalidation. */
export function useAdminMutation<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  opts: {
    invalidate?: QueryKey[];
    success?: string | ((r: TResult) => string);
    onSuccess?: (r: TResult) => void;
  } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      for (const key of opts.invalidate ?? []) void qc.invalidateQueries({ queryKey: key });
      const msg = typeof opts.success === "function" ? opts.success(result) : opts.success;
      if (msg) toast.success(msg);
      opts.onSuccess?.(result);
    },
    onError: (err) => toast.error(errorText(err), { duration: 8000 }),
  });
}

export function FilePicker({
  accept,
  label,
  onFile,
  disabled,
  hint,
}: {
  accept: string;
  label: string;
  onFile: (f: File) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const take = (f: File | undefined) => {
    if (!f) return;
    setName(f.name);
    onFile(f);
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border border-dashed p-5 text-center text-sm transition",
        over ? "border-neutral-900 bg-neutral-50" : "border-neutral-300",
        disabled && "opacity-50",
      )}
    >
      <Upload className="size-5 text-neutral-400" />
      <button
        type="button"
        disabled={disabled}
        className="font-medium underline-offset-4 hover:underline"
        onClick={() => ref.current?.click()}
      >
        {label}
      </button>
      <span className="text-xs text-neutral-500">{name ?? hint ?? "or drop a file here"}</span>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm",
        className,
      )}
      {...props}
    />
  );
}

export function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-red-600">{message}</p> : null;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center text-sm text-neutral-500">
      {children}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      {errorText(error)}{" "}
      {retry && (
        <button type="button" className="underline" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}

export const fmtBytes = (n: number) =>
  n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
