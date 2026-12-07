"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { Shirt, Upload } from "lucide-react";
import type { PublishStatus } from "@ums/shared";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api/client";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  /** Small line above the title, e.g. a back link. */
  eyebrow?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2">{eyebrow}</div>}
        <h1 className="type-heading-m truncate">{title}</h1>
        {description && (
          <p className="type-body-s mt-1 max-w-2xl text-fg-secondary">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** White surface card with an optional heading row. The building block of admin screens. */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  id,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("rounded-lg border border-line bg-surface p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {title && <h2 className="type-label-l">{title}</h2>}
            {description && <p className="type-body-s mt-0.5 text-fg-secondary">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const STATUS_STYLES: Record<string, string> = {
  PUBLISHED: "bg-success/10 text-success",
  VALID: "bg-success/10 text-success",
  DRAFT: "bg-warning/10 text-warning",
  UPLOADED: "bg-warning/10 text-warning",
  INVALID: "bg-danger/10 text-danger",
  ARCHIVED: "bg-canvas text-fg-tertiary",
};
const STATUS_LABELS: Record<string, string> = { PUBLISHED: "Live" };

export function StatusBadge({ status }: { status: PublishStatus | string }) {
  const label = STATUS_LABELS[status] ?? status.charAt(0) + status.slice(1).toLowerCase();
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium",
        STATUS_STYLES[status] ?? "bg-canvas text-fg-secondary",
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

/** Square product image, or a garment icon on the canvas tint when there is no photo yet. */
export function ProductThumb({
  url,
  alt = "",
  className,
}: {
  url?: string | null;
  alt?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-canvas", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="size-full object-cover" />
      ) : (
        <div className="grid size-full place-items-center text-fg-tertiary/60">
          <Shirt className="size-1/3" strokeWidth={1.25} />
        </div>
      )}
    </div>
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

/** Drop zone + file button. `multiple` hands every dropped/picked file to `onFiles`. */
export function FilePicker({
  accept,
  label,
  onFile,
  onFiles,
  multiple,
  disabled,
  hint,
  className,
}: {
  accept: string;
  label: string;
  onFile?: (f: File) => void;
  onFiles?: (f: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  hint?: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const take = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])];
    if (!files.length || disabled) return;
    if (!multiple) {
      setName(files[0]!.name);
      onFile?.(files[0]!);
    }
    onFiles?.(multiple ? files : files.slice(0, 1));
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
        take(e.dataTransfer.files);
      }}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-md border border-dashed p-5 text-center transition-colors",
        over ? "border-brand bg-brand-tint/50" : "border-line-strong",
        disabled && "opacity-50",
        className,
      )}
    >
      <Upload className="size-5 text-fg-tertiary" />
      <button
        type="button"
        disabled={disabled}
        className="type-label-m text-fg-brand underline-offset-4 hover:underline"
        onClick={() => ref.current?.click()}
      >
        {label}
      </button>
      <span className="text-xs text-fg-secondary">{name ?? hint ?? "or drop a file here"}</span>
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          take(e.target.files);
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
        "h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40",
        className,
      )}
      {...props}
    />
  );
}

export function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-danger">{message}</p> : null;
}

export function EmptyState({
  children,
  icon,
  action,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong p-10 text-center">
      {icon && <div className="text-fg-tertiary">{icon}</div>}
      <div className="type-body-s text-fg-secondary">{children}</div>
      {action}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="type-body-s rounded-lg border border-danger/30 bg-danger/5 p-4 text-danger">
      {errorText(error)}{" "}
      {retry && (
        <button type="button" className="underline" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return <p className="type-body-s text-fg-secondary">{label}</p>;
}

export const fmtBytes = (n: number) =>
  n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;

/** Whole tögrög typed by staff ↔ integer minor units stored by the API. */
export const toMinor = (major: string) => Math.round(Number(major.replace(/[^\d.]/g, "")) * 100);
export const toMajor = (minor: number) => (minor ? String(minor / 100) : "");
