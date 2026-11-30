"use client";

import { AddToCartButton } from "./add-to-cart-dialog";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  CloudOff,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Redo2,
  Save,
  Type,
  Undo2,
} from "lucide-react";
import {
  createEmptyDesign,
  type CameraView,
  type DesignDocument,
  type ProductConfiguration,
} from "@ums/shared";
import { zoneColorsFor } from "@/features/products/garment-colors";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/use-media-query";
import { designsApi, storeApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import { useEditorStore } from "./state/editor-store";
import { clearDraft, readDraft, type LocalDraft } from "./state/persistence";
import { useDesignPersistence } from "./state/use-design-persistence";
import { useEditorShortcuts } from "./state/use-editor-shortcuts";
import { ColorsPanel } from "./panels/colors-panel";
import { LogosPanel } from "./panels/logos-panel";
import { TextPanel } from "./panels/text-panel";
import { LayersPanel } from "./panels/layers-panel";
import { Inspector } from "./panels/inspector";

// WebGL is client-only and heavy: lazy-load the viewport.
const EditorViewport = dynamic(
  () => import("./components/editor-viewport").then((m) => m.EditorViewport),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center text-sm text-neutral-500">
        Preparing 3D editor…
      </div>
    ),
  },
);

type Tool = "colors" | "logos" | "text" | "layers";

interface Loaded {
  config: ProductConfiguration;
  doc?: DesignDocument;
  design?: { id: string; name: string };
}

function findRecovery(
  productKey: string,
  config: ProductConfiguration,
  doc?: DesignDocument,
  designId?: string,
) {
  const draft = readDraft(productKey);
  if (
    draft &&
    !draft.synced &&
    draft.doc.productId === config.productId &&
    draft.doc.configVersion === config.version &&
    (draft.design.id ?? null) === (designId ?? null) &&
    (!doc || draft.doc.updatedAt > doc.updatedAt)
  )
    return draft;
  return null;
}

function useEditorData(productKey: string, designId: string | null) {
  return useQuery<Loaded>({
    queryKey: ["editor", productKey, designId],
    queryFn: async () => {
      if (designId) {
        const design = await designsApi.get(designId);
        const config = await storeApi.configuration(design.productId, design.configVersion);
        return { config, doc: design.document, design: { id: design.id, name: design.name } };
      }
      return { config: await storeApi.configuration(productKey) };
    },
    // Always load fresh on entry (new publishes, other-device saves); stable while open.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

export function EditorPage({
  productKey,
  designId: designIdFromUrl,
  initialColorId: initialColorFromUrl = null,
}: {
  productKey: string;
  designId: string | null;
  /** Garment colour picked before entering (e.g. on the home page); applies to new designs only. */
  initialColorId?: string | null;
}) {
  // The URL gains ?design= after the first save; that must not reload the open editor.
  const [designId] = useState(designIdFromUrl);
  const [initialColorId] = useState(initialColorFromUrl);
  const query = useEditorData(productKey, designId);
  const ready = useEditorStore((s) => s.config !== null && s.doc !== null);
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);
  // Checked per editor visit (not cached with the query) — e.g. after a sign-in round-trip.
  const foundRecovery = useMemo(
    () =>
      query.data
        ? findRecovery(productKey, query.data.config, query.data.doc, query.data.design?.id)
        : null,
    [query.data, productKey],
  );
  const recovery = recoveryDismissed ? null : foundRecovery;

  // Initialise the store once data arrives (not on every refetch).
  useEffect(() => {
    if (!query.data) return;
    const { config, doc, design } = query.data;
    const startDoc =
      doc ??
      (initialColorId
        ? { ...createEmptyDesign(config), zoneColors: zoneColorsFor(config, initialColorId) }
        : undefined);
    useEditorStore.getState().init(config, startDoc, design);
    return () => useEditorStore.getState().reset();
  }, [query.data, initialColorId]);

  if (query.isError) {
    const err = query.error;
    const notFound = err instanceof ApiError && err.status === 404;
    const unauth = err instanceof ApiError && err.status === 401;
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-sm space-y-4">
          <h1 className="text-xl font-semibold">
            {unauth
              ? "Sign in to open this design"
              : notFound
                ? "This product can’t be customised"
                : "Something went wrong"}
          </h1>
          <p className="text-sm text-neutral-500">
            {unauth
              ? "Saved designs are private to your account."
              : notFound
                ? "It may not be published yet, or the design was removed."
                : (err as Error).message}
          </p>
          <div className="flex justify-center gap-2">
            {unauth ? (
              <Link
                className={buttonVariants()}
                href={`/login?next=${encodeURIComponent(`/editor/${productKey}?design=${designId}`)}`}
              >
                Sign in
              </Link>
            ) : (
              <Button variant="outline" onClick={() => query.refetch()}>
                Try again
              </Button>
            )}
            <Link className={buttonVariants({ variant: "ghost" })} href="/shop">
              Back to shop
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!query.data || !ready) return <EditorSkeleton />;

  return (
    <EditorWorkspace
      productKey={productKey}
      recovery={recovery}
      onRecover={() => {
        if (!recovery || !query.data) return;
        useEditorStore
          .getState()
          .init(
            query.data.config,
            recovery.doc,
            recovery.design.id ? { id: recovery.design.id, name: recovery.design.name } : undefined,
          );
        useEditorStore.setState({ dirty: true, design: recovery.design });
        setRecoveryDismissed(true);
        toast.success("Recovered your unsaved changes");
      }}
      onDiscardRecovery={() => {
        clearDraft(productKey);
        setRecoveryDismissed(true);
      }}
    />
  );
}

function EditorSkeleton() {
  return (
    <div className="flex h-dvh flex-col">
      <div className="h-14 border-b" />
      <div className="flex flex-1">
        <div className="hidden w-80 space-y-3 border-r p-4 md:block">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
        <div className="grid flex-1 place-items-center bg-[#f3f2ef] text-sm text-neutral-500">
          Loading product configuration…
        </div>
      </div>
    </div>
  );
}

const TOOLS: { key: Tool; label: string; icon: typeof Palette }[] = [
  { key: "colors", label: "Colours", icon: Palette },
  { key: "logos", label: "Logos", icon: ImageIcon },
  { key: "text", label: "Text", icon: Type },
  { key: "layers", label: "Layers", icon: Layers },
];

function EditorWorkspace({
  productKey,
  recovery,
  onRecover,
  onDiscardRecovery,
}: {
  productKey: string;
  recovery: LocalDraft | null;
  onRecover: () => void;
  onDiscardRecovery: () => void;
}) {
  const config = useEditorStore((s) => s.config)!;
  const selectedId = useEditorStore((s) => s.selectedId);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const notice = useEditorStore((s) => s.notice);
  const elementCount = useEditorStore((s) => s.doc?.elements.length ?? 0);
  const { save, signedIn } = useDesignPersistence(productKey);
  // Panels are mounted once for the active layout (not hidden copies).
  const isMd = useMediaQuery("(min-width: 768px)", true);
  const isLg = useMediaQuery("(min-width: 1024px)", true);
  useEditorShortcuts(() => void save());

  const enabledTools = useMemo(
    () =>
      TOOLS.filter(
        (t) =>
          t.key === "layers" ||
          (t.key === "colors"
            ? config.tools.colors
            : t.key === "logos"
              ? config.tools.logos
              : config.tools.text),
      ),
    [config.tools],
  );
  const [tool, setTool] = useState<Tool>(enabledTools[0]?.key ?? "layers");

  useEffect(() => {
    if (!notice) return;
    if (notice.tone === "error") toast.error(notice.message, { id: "editor-notice" });
    else toast(notice.message, { id: "editor-notice" });
  }, [notice]);

  const panel = (
    <>
      {tool === "colors" && <ColorsPanel />}
      {tool === "logos" && <LogosPanel />}
      {tool === "text" && <TextPanel />}
      {tool === "layers" && <LayersPanel />}
    </>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white text-neutral-900">
      <TopBar
        productKey={productKey}
        canUndo={canUndo}
        canRedo={canRedo}
        onSave={() => void save()}
        signedIn={signedIn}
      />

      {recovery && (
        <div
          className="flex flex-wrap items-center gap-3 border-b bg-amber-50 px-4 py-2 text-sm text-amber-900"
          role="status"
        >
          <span>You have unsaved changes from {new Date(recovery.savedAt).toLocaleString()}.</span>
          <Button size="sm" onClick={onRecover}>
            Restore
          </Button>
          <Button size="sm" variant="ghost" onClick={onDiscardRecovery}>
            Discard
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Tool rail + panel (tablet/desktop) */}
        {isMd && (
          <aside className="flex w-[22rem] shrink-0 border-r">
            <nav
              className="flex w-16 flex-col items-center gap-1 border-r py-3"
              aria-label="Editor tools"
            >
              {enabledTools.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTool(t.key)}
                  aria-pressed={tool === t.key}
                  className={cn(
                    "flex w-12 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium transition",
                    tool === t.key
                      ? "bg-neutral-900 text-white"
                      : "text-neutral-500 hover:bg-neutral-100",
                  )}
                >
                  <t.icon className="size-4" />
                  {t.label}
                  {t.key === "layers" && elementCount > 0 && (
                    <span className="sr-only">({elementCount})</span>
                  )}
                </button>
              ))}
            </nav>
            <div className="min-w-0 flex-1 overflow-y-auto p-4">{panel}</div>
          </aside>
        )}

        {/* Viewport */}
        <main className="relative min-h-[50dvh] min-w-0 flex-1 bg-[#f3f2ef] md:min-h-0">
          <EditorViewport config={config} />
          <CameraBar />
          <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-white/80 px-3 py-1 text-[11px] text-neutral-500 backdrop-blur">
            {elementCount}/{config.limits.maxElements} layers
          </div>
        </main>

        {/* Inspector (desktop) */}
        {selectedId && isLg && (
          <aside className="w-80 shrink-0 overflow-y-auto border-l p-4">
            <Inspector />
          </aside>
        )}

        {/* Mobile panel */}
        {!isMd && (
          <div className="flex max-h-[45dvh] min-h-0 flex-col border-t">
            <div className="flex shrink-0 border-b">
              {enabledTools.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setTool(t.key);
                    useEditorStore.getState().select(null);
                  }}
                  className={cn(
                    "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]",
                    tool === t.key && !selectedId ? "text-neutral-900" : "text-neutral-400",
                  )}
                >
                  <t.icon className="size-4" />
                  {t.label}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {selectedId ? <Inspector /> : panel}
            </div>
          </div>
        )}
      </div>
      {/* Tablet: inspector below the viewport */}
      {selectedId && isMd && !isLg && (
        <div className="max-h-[40dvh] overflow-y-auto border-t p-4">
          <Inspector />
        </div>
      )}
    </div>
  );
}

function SaveStatus({ signedIn }: { signedIn: boolean }) {
  const save = useEditorStore((s) => s.save);
  const dirty = useEditorStore((s) => s.dirty);
  if (save.status === "saving")
    return (
      <span className="flex items-center gap-1.5 text-xs text-neutral-500">
        <Loader2 className="size-3.5 animate-spin" /> Saving…
      </span>
    );
  if (save.status === "error")
    return (
      <span
        className="flex max-w-56 items-center gap-1.5 truncate text-xs text-red-600"
        title={save.message}
      >
        <CloudOff className="size-3.5 shrink-0" /> {save.message}
      </span>
    );
  if (dirty)
    return (
      <span className="text-xs text-neutral-500">
        {signedIn ? "Unsaved changes" : "Kept on this device · sign in to save"}
      </span>
    );
  if (save.status === "saved")
    return (
      <span className="flex items-center gap-1.5 text-xs text-emerald-700">
        <Check className="size-3.5" /> Saved
      </span>
    );
  return null;
}

function TopBar({
  productKey,
  canUndo,
  canRedo,
  onSave,
  signedIn,
}: {
  productKey: string;
  canUndo: boolean;
  canRedo: boolean;
  onSave: () => void;
  signedIn: boolean;
}) {
  const config = useEditorStore((s) => s.config)!;
  const design = useEditorStore((s) => s.design);
  const saving = useEditorStore((s) => s.save.status === "saving");
  const { undo, redo, setDesign } = useEditorStore.getState();

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3">
      <Link
        className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
        aria-label="Back to product"
        href={`/products/${config.productSlug}`}
      >
        <ArrowLeft />
      </Link>
      <div className="min-w-0">
        <p className="truncate text-[11px] uppercase tracking-wider text-neutral-400">
          {config.productName}
        </p>
        <Input
          aria-label="Design name"
          value={design.name}
          maxLength={80}
          onChange={(e) => {
            setDesign({ ...design, name: e.target.value });
            useEditorStore.setState({ dirty: true });
          }}
          className="h-6 w-44 border-transparent px-0 text-sm font-medium shadow-none focus-visible:border-neutral-300 focus-visible:px-1 sm:w-64"
        />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Undo"
          title="Undo (⌘Z)"
          disabled={!canUndo}
          onClick={undo}
        >
          <Undo2 />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Redo"
          title="Redo (⇧⌘Z)"
          disabled={!canRedo}
          onClick={redo}
        >
          <Redo2 />
        </Button>
        <div className="mx-2 hidden sm:block">
          <SaveStatus signedIn={signedIn} />
        </div>
        <AddToCartButton />
        <Button
          size="sm"
          variant={signedIn ? "default" : "ghost"}
          aria-label={signedIn ? "Save" : "Sign in to save"}
          onClick={onSave}
          disabled={saving || !design.name.trim()}
          data-product={productKey}
        >
          <Save /> {signedIn ? "Save" : <span className="hidden sm:inline">Sign in to save</span>}
        </Button>
      </div>
    </header>
  );
}

const VIEWS: { key: CameraView; label: string }[] = [
  { key: "front", label: "Front" },
  { key: "back", label: "Back" },
  { key: "left", label: "Left" },
  { key: "right", label: "Right" },
];

function CameraBar() {
  const requestView = useEditorStore((s) => s.requestView);
  return (
    <div
      className="absolute top-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-white/85 p-1 shadow-sm backdrop-blur"
      role="toolbar"
      aria-label="Camera views"
    >
      {VIEWS.map((v) => (
        <button
          key={v.key}
          type="button"
          onClick={() => requestView(v.key)}
          className="rounded-full px-3 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-900 hover:text-white"
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}
