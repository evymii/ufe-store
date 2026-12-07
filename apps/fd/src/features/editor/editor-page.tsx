"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  CloudOff,
  Layers,
  Loader2,
  Download,
  Minus,
  Move,
  MousePointerClick,
  Palette,
  PanelLeftClose,
  Pencil,
  Plus,
  Redo2,
  RotateCw,
  Shield,
  Type,
  Undo2,
} from "lucide-react";
import {
  createEmptyDesign,
  formatMoney,
  isModelGarment,
  type CameraView,
  type DesignDocument,
  type DesignShareChoice,
  type ProductConfiguration,
} from "@ums/shared";
import { t } from "@/i18n";
import { zoneColorsFor } from "@/features/products/garment-colors";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { routes } from "@/lib/routes";
import { useMediaQuery } from "@/hooks/use-media-query";
import { designsApi, galleryApi, storeApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import { useEditorStore, useViewStore, type DesignMeta } from "./state/editor-store";
import { clearDraft, readDraft, type LocalDraft } from "./state/persistence";
import { useDesignPersistence } from "./state/use-design-persistence";
import { useEditorShortcuts } from "./state/use-editor-shortcuts";
import { ColorsPanel } from "./panels/colors-panel";
import { LogosPanel } from "./panels/logos-panel";
import { TextPanel } from "./panels/text-panel";
import { LayersPanel } from "./panels/layers-panel";
import { Inspector } from "./panels/inspector";
import { OrderSheet } from "./order-sheet";
import { GarmentSwitcher } from "./garment-switcher";
import { SaveDialog } from "./save-dialog";
import { captureViews, exportDesignGlb } from "./components/snapshot-capture";
import {
  buildDesignZip,
  EXPORT_IMAGE_SIZE,
  EXPORT_VIEWS,
  exportBaseName,
} from "./lib/design-export";
import {
  studioTargetProps,
  useSignalStudioReady,
} from "@/features/studio-transition/studio-transition";

const E = t.editor;

// WebGL is client-only and heavy: lazy-load the viewport.
const EditorViewport = dynamic(
  () => import("./components/editor-viewport").then((m) => m.EditorViewport),
  {
    ssr: false,
    loading: () => (
      <div className="type-body-s grid h-full place-items-center text-fg-secondary">
        {E.loading}
      </div>
    ),
  },
);

type Tool = "colors" | "logos" | "text" | "layers";

interface Loaded {
  config: ProductConfiguration;
  doc?: DesignDocument;
  design?: DesignMeta;
  /** Started from a gallery design: unsaved until the visitor saves it as their own. */
  copy?: boolean;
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

function useEditorData(productKey: string, designId: string | null, fromId: string | null) {
  return useQuery<Loaded>({
    queryKey: ["editor", productKey, designId, fromId],
    queryFn: async () => {
      if (!designId && fromId) {
        // A gallery design as the starting point: a new, unsaved copy on its configuration.
        const from = await galleryApi.design(fromId);
        const config = await storeApi.configuration(from.productId, from.configVersion);
        const now = new Date().toISOString();
        return {
          config,
          doc: { ...from.document, createdAt: now, updatedAt: now },
          design: { id: null, name: E.top.copyName(from.name).slice(0, 80) },
          copy: true,
        };
      }
      if (designId) {
        const design = await designsApi.get(designId);
        const config = await storeApi.configuration(design.productId, design.configVersion);
        return {
          config,
          doc: design.document,
          design: {
            id: design.id,
            name: design.name,
            sharing: design.sharing,
            inGallery: design.inGallery,
          },
        };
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
  fromDesignId = null,
  initialColorId: initialColorFromUrl = null,
}: {
  productKey: string;
  designId: string | null;
  /** A gallery design to start from (`?from=`), when no saved design is opened. */
  fromDesignId?: string | null;
  /** Garment colour picked before entering (e.g. on the home page); applies to new designs only. */
  initialColorId?: string | null;
}) {
  // The URL gains ?design= after the first save; that must not reload the open editor.
  const [designId] = useState(designIdFromUrl);
  const [initialColorId] = useState(initialColorFromUrl);
  const [fromId] = useState(fromDesignId);
  const query = useEditorData(productKey, designId, fromId);
  const ready = useEditorStore((s) => s.config !== null && s.doc !== null);
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);
  useSignalStudioReady(query.isError || (!!query.data && ready));
  // Checked per editor visit (not cached with the query) — e.g. after a sign-in round-trip.
  const foundRecovery = useMemo(
    () =>
      query.data && !query.data.copy
        ? findRecovery(
            productKey,
            query.data.config,
            query.data.doc,
            query.data.design?.id ?? undefined,
          )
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
    // A copy is unsaved work: keep it in the device draft and offer to save it.
    if (query.data.copy) useEditorStore.setState({ dirty: true });
    return () => useEditorStore.getState().reset();
  }, [query.data, initialColorId]);

  if (query.isError) {
    const err = query.error;
    const notFound = err instanceof ApiError && err.status === 404;
    const unauth = err instanceof ApiError && err.status === 401;
    return (
      <div className="grid min-h-dvh place-items-center bg-page p-6 text-center">
        <div className="max-w-sm space-y-4">
          <h1 className="type-heading-m">
            {unauth
              ? E.errors.signInTitle
              : notFound
                ? E.errors.notFoundTitle
                : E.errors.genericTitle}
          </h1>
          <p className="type-body-s text-fg-secondary">
            {unauth
              ? E.errors.signInBody
              : notFound
                ? E.errors.notFoundBody
                : (err as Error).message}
          </p>
          <div className="flex justify-center gap-2">
            {unauth ? (
              <Link
                className={buttonVariants()}
                href={routes.signIn(routes.editor(productKey, { design: designId ?? undefined }))}
              >
                {E.errors.signIn}
              </Link>
            ) : (
              <Button variant="outline" onClick={() => query.refetch()}>
                {E.errors.retry}
              </Button>
            )}
            <Link className={buttonVariants({ variant: "ghost" })} href={routes.shop()}>
              {E.errors.backToShop}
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
        toast.success(E.recovery.restored);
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
    <div className="flex h-dvh flex-col bg-page">
      <div className="h-14 border-b border-line" />
      <div className="flex flex-1">
        <div className="hidden w-[26rem] space-y-3 border-r border-line p-6 md:block">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-40 w-full" />
        </div>
        <div className="type-body-s grid flex-1 place-items-center bg-canvas text-fg-secondary">
          {E.loadingConfig}
        </div>
      </div>
    </div>
  );
}

const TOOLS: { key: Tool; label: string; icon: typeof Palette }[] = [
  { key: "colors", label: E.tools.colors, icon: Palette },
  { key: "logos", label: E.tools.logos, icon: Shield },
  { key: "text", label: E.tools.text, icon: Type },
  { key: "layers", label: E.tools.layers, icon: Layers },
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
  const notice = useEditorStore((s) => s.notice);
  const { save, signedIn } = useDesignPersistence(productKey);
  // Panels are mounted once for the active layout (not hidden copies).
  const isMd = useMediaQuery("(min-width: 768px)", true);
  const isLg = useMediaQuery("(min-width: 1024px)", true);
  useEditorShortcuts(() => void save());
  const [orderOpen, setOrderOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);

  const enabledTools = useMemo(
    () =>
      TOOLS.filter(
        (tl) =>
          tl.key === "layers" ||
          (tl.key === "colors"
            ? config.tools.colors
            : tl.key === "logos"
              ? config.tools.logos
              : config.tools.text),
      ),
    [config.tools],
  );
  const [tool, setTool] = useState<Tool>(enabledTools[0]?.key ?? "layers");
  const pickTool = (k: Tool) => {
    setTool(k);
    setPanelOpen(true);
  };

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
  const orderSheet = <OrderSheet open={orderOpen} onOpenChange={setOrderOpen} />;
  /** Explicit save from the dialog (or the sign-in redirect when signed out). */
  const saveAs = async (sharing?: DesignShareChoice) => {
    const ok = await save({ sharing });
    if (ok && sharing)
      toast(sharing === "PUBLIC" ? E.top.saveDialog.savedPublic : E.top.saveDialog.savedPrivate, {
        id: "editor-save",
      });
    return ok;
  };

  if (!isMd)
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-page text-fg">
        <TopBar productKey={productKey} onSave={saveAs} signedIn={signedIn} compact />
        {recovery && (
          <RecoveryBar recovery={recovery} onRecover={onRecover} onDiscard={onDiscardRecovery} />
        )}
        <main {...studioTargetProps} className="relative min-h-0 flex-1 bg-canvas">
          <EditorViewport config={config} />
          <GarmentSwitcher current={config.productSlug} className="absolute top-2 left-2 z-10" />
          <CameraBar className="bottom-3" />
        </main>
        <section
          className="flex max-h-[38dvh] min-h-0 flex-col rounded-t-2xl border-t border-line bg-surface shadow-[0_-8px_24px_rgb(14_16_20/0.06)]"
          aria-label={selectedId ? E.inspector.eyebrow : TOOLS.find((x) => x.key === tool)?.label}
        >
          <span
            aria-hidden
            className="mx-auto mt-1.5 h-1 w-10 shrink-0 rounded-full bg-line-strong"
          />
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-3">
            {selectedId ? <Inspector /> : panel}
          </div>
          <SummaryBar onAdd={() => setOrderOpen(true)} />
        </section>
        <nav className="grid shrink-0 grid-cols-4 gap-1 border-t border-line bg-surface p-1">
          {enabledTools.map((tl) => (
            <ToolButton
              key={tl.key}
              tool={tl}
              active={tool === tl.key && !selectedId}
              onClick={() => {
                pickTool(tl.key);
                useEditorStore.getState().select(null);
              }}
            />
          ))}
        </nav>
        {orderSheet}
      </div>
    );

  // Tablets keep the inspector in the side panel; desktops float it over the canvas (Figma).
  const inspectorInPanel = !!selectedId && !isLg;
  const current = TOOLS.find((x) => x.key === tool)!;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-page text-fg">
      <TopBar productKey={productKey} onSave={saveAs} signedIn={signedIn} />
      {recovery && (
        <RecoveryBar recovery={recovery} onRecover={onRecover} onDiscard={onDiscardRecovery} />
      )}

      <div className="flex min-h-0 flex-1">
        <nav
          className="flex w-22 shrink-0 flex-col items-center gap-2 border-r border-line py-4"
          aria-label={E.tools.label}
        >
          {enabledTools.map((tl) => (
            <ToolButton
              key={tl.key}
              tool={tl}
              active={tool === tl.key && panelOpen}
              onClick={() =>
                tool === tl.key && panelOpen ? setPanelOpen(false) : pickTool(tl.key)
              }
            />
          ))}
        </nav>

        {(panelOpen || inspectorInPanel) && (
          <aside className="w-85 shrink-0 overflow-y-auto border-r border-line px-6 py-6">
            {inspectorInPanel ? (
              <Inspector />
            ) : (
              <>
                <header className="mb-6 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="type-heading-m">{E.panels[current.key].title}</h2>
                    <p className="type-body-s text-fg-secondary">{E.panels[current.key].lead}</p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={E.panels.collapse}
                    onClick={() => setPanelOpen(false)}
                  >
                    <PanelLeftClose />
                  </Button>
                </header>
                {panel}
              </>
            )}
          </aside>
        )}

        <main {...studioTargetProps} className="relative min-w-0 flex-1 bg-canvas">
          <EditorViewport config={config} />
          <CanvasHint />
          <ZoomControl />
          <CameraBar className="bottom-6" />
          {/* One right-hand column: the selected layer on top, the summary below; the
              inspector scrolls within the space left, so the two never overlap. */}
          <div className="pointer-events-none absolute inset-y-6 right-6 flex w-90 flex-col gap-4">
            {selectedId && isLg && (
              <div className="pointer-events-auto min-h-0 overflow-y-auto rounded-2xl bg-surface p-5 shadow-lg">
                <Inspector />
              </div>
            )}
            <SummaryCard
              className="pointer-events-auto mt-auto shrink-0"
              onAdd={() => setOrderOpen(true)}
            />
          </div>
        </main>
      </div>
      {orderSheet}
    </div>
  );
}

function ToolButton({
  tool,
  active,
  onClick,
}: {
  tool: (typeof TOOLS)[number];
  active: boolean;
  onClick: () => void;
}) {
  const Icon = tool.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "type-label-s flex w-18 flex-col items-center gap-1.5 rounded-xl py-3 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 max-md:w-auto max-md:gap-0.5 max-md:py-1.5",
        active ? "bg-brand-tint text-fg-brand" : "text-fg-secondary hover:bg-canvas",
      )}
    >
      <Icon className="size-5" />
      {tool.label}
    </button>
  );
}

function RecoveryBar({
  recovery,
  onRecover,
  onDiscard,
}: {
  recovery: LocalDraft;
  onRecover: () => void;
  onDiscard: () => void;
}) {
  return (
    <div
      className="type-body-s flex flex-wrap items-center gap-3 border-b border-line bg-warning/10 px-4 py-2 text-fg"
      role="status"
    >
      <span>{E.recovery.found(new Date(recovery.savedAt).toLocaleString("mn-MN"))}</span>
      <Button size="sm" onClick={onRecover}>
        {E.recovery.restore}
      </Button>
      <Button size="sm" variant="ghost" onClick={onDiscard}>
        {E.recovery.discard}
      </Button>
    </div>
  );
}

function SaveStatus({ signedIn }: { signedIn: boolean }) {
  const save = useEditorStore((s) => s.save);
  const dirty = useEditorStore((s) => s.dirty);
  const base = "type-body-s flex items-center gap-1.5";
  if (save.status === "saving")
    return (
      <span className={cn(base, "text-fg-secondary")}>
        <Loader2 className="size-3.5 animate-spin" /> {E.top.saving}
      </span>
    );
  if (save.status === "error")
    return (
      <span className={cn(base, "max-w-56 truncate text-danger")} title={save.message}>
        <CloudOff className="size-3.5 shrink-0" /> {save.message}
      </span>
    );
  if (dirty)
    return (
      <span className={cn(base, "text-fg-secondary")}>
        {signedIn ? E.top.unsaved : E.top.keptOnDevice}
      </span>
    );
  if (save.status === "saved")
    return (
      <span className={cn(base, "text-fg-secondary")}>
        <Check className="size-3.5 text-success" /> {E.top.saved}
      </span>
    );
  return null;
}

function TopBar({
  productKey,
  onSave,
  signedIn,
  compact = false,
}: {
  productKey: string;
  onSave: (sharing?: DesignShareChoice) => Promise<boolean>;
  signedIn: boolean;
  compact?: boolean;
}) {
  const config = useEditorStore((s) => s.config)!;
  const design = useEditorStore((s) => s.design);
  const saving = useEditorStore((s) => s.save.status === "saving");
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const { undo, redo, setDesign } = useEditorStore.getState();
  const [saveOpen, setSaveOpen] = useState(false);

  const history = (
    <div className="flex items-center gap-1">
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={E.top.undo}
        title={E.top.undo}
        disabled={!canUndo}
        onClick={undo}
      >
        <Undo2 />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={E.top.redo}
        title={E.top.redo}
        disabled={!canRedo}
        onClick={redo}
      >
        <Redo2 />
      </Button>
    </div>
  );

  return (
    <header
      className={cn(
        "relative flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 md:px-4",
        compact && "h-12 gap-1",
      )}
    >
      <Link
        className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
        aria-label={E.top.back}
        href={isModelGarment(config.productId) ? routes.home() : routes.product(config.productSlug)}
      >
        <ArrowLeft />
      </Link>
      {!compact && <GarmentSwitcher current={config.productSlug} />}
      <div className={cn("flex min-w-0 gap-x-3", compact ? "flex-1 flex-col" : "items-center")}>
        <label className="group flex min-w-0 items-center gap-1.5">
          <input
            aria-label={E.top.designName}
            value={design.name}
            maxLength={80}
            onChange={(e) => {
              setDesign({ ...design, name: e.target.value });
              useEditorStore.setState({ dirty: true });
            }}
            className={cn(
              "min-w-0 truncate rounded bg-transparent outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              compact ? "type-label-l w-full" : "type-heading-s w-80",
            )}
          />
          {!compact && <Pencil className="size-4 shrink-0 text-fg-tertiary" aria-hidden />}
        </label>
        <SaveStatus signedIn={signedIn} />
      </div>
      {compact ? (
        <div className="ml-auto flex items-center gap-1">
          {history}
          <ExportButton compact />
        </div>
      ) : (
        <>
          <div className="absolute left-1/2 -translate-x-1/2">{history}</div>
          <div className="ml-auto" />
          <ExportButton />
          <Button
            variant="outline"
            onClick={() => (signedIn ? setSaveOpen(true) : void onSave())}
            disabled={saving || !design.name.trim()}
            data-product={productKey}
          >
            {signedIn ? E.top.save : E.top.signInToSave}
          </Button>
          <SaveDialog open={saveOpen} onOpenChange={setSaveOpen} onSave={onSave} />
        </>
      )}
    </header>
  );
}

/** Downloads the design as one ZIP: the 3D product (GLB) and a PNG of each side. */
function ExportButton({ compact = false }: { compact?: boolean }) {
  const name = useEditorStore((s) => s.design.name);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      // No selection frame or placement ghost in the files; let the scene redraw first.
      const { select, cancelInteraction } = useEditorStore.getState();
      select(null);
      cancelInteraction();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const views = captureViews(EXPORT_VIEWS, EXPORT_IMAGE_SIZE, "image/png");
      const glb = await exportDesignGlb();
      if (!glb) throw new Error("3D view not ready");
      const zip = buildDesignZip(glb, views);
      const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
      const a = Object.assign(document.createElement("a"), {
        href: url,
        download: `${exportBaseName(name)}.zip`,
      });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast(E.top.exported, { id: "editor-export" });
    } catch {
      toast.error(E.top.exportFailed, { id: "editor-export" });
    } finally {
      setBusy(false);
    }
  };
  return compact ? (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label={E.top.export}
      title={E.top.exportHint}
      disabled={busy}
      onClick={() => void run()}
    >
      <Download />
    </Button>
  ) : (
    <Button variant="ghost" title={E.top.exportHint} disabled={busy} onClick={() => void run()}>
      <Download /> {busy ? E.top.exporting : E.top.export}
    </Button>
  );
}

function CanvasHint() {
  const mode = useEditorStore((s) => s.interaction.mode);
  const selected = useEditorStore((s) => !!s.selectedId);
  const [Icon, text] =
    mode === "placing"
      ? [MousePointerClick, E.hints.placing]
      : selected
        ? [Move, E.hints.selected]
        : [RotateCw, E.hints.orbit];
  return (
    <p className="type-body-s pointer-events-none absolute top-6 left-6 flex h-9 items-center gap-2 rounded-full bg-surface/90 px-4 text-fg shadow-sm backdrop-blur">
      <Icon className="size-4" /> {text}
    </p>
  );
}

const VIEWS: CameraView[] = ["front", "back", "left", "right"];

function CameraBar({ className }: { className?: string }) {
  const requestView = useEditorStore((s) => s.requestView);
  const current = useEditorStore((s) => s.cameraRequest?.view ?? "front");
  return (
    <div
      className={cn(
        "absolute left-1/2 flex -translate-x-1/2 gap-1 rounded-full border border-line bg-surface p-1 shadow-sm",
        className,
      )}
      role="toolbar"
      aria-label={E.views.label}
    >
      {VIEWS.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={current === v}
          onClick={() => requestView(v)}
          className={cn(
            "type-label-m h-9 rounded-full px-4 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
            current === v ? "bg-inverse text-fg-inverse" : "text-fg-secondary hover:bg-canvas",
          )}
        >
          {E.views[v]}
        </button>
      ))}
    </div>
  );
}

function ZoomControl() {
  const zoom = useViewStore((s) => s.zoom);
  const requestZoom = useViewStore((s) => s.requestZoom);
  return (
    <div
      className="absolute bottom-6 left-6 flex items-center rounded-full border border-line bg-surface p-1 shadow-sm"
      role="group"
      aria-label={E.zoom.label}
    >
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={E.zoom.out}
        onClick={() => requestZoom("out")}
      >
        <Minus />
      </Button>
      <button
        type="button"
        title={E.zoom.reset}
        onClick={() => requestZoom("reset")}
        className="type-label-m w-14 rounded-full text-center tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        {Math.round(zoom * 100)}%
      </button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={E.zoom.in}
        onClick={() => requestZoom("in")}
      >
        <Plus />
      </Button>
    </div>
  );
}

/** Live product, counts and price for the summary card and the mobile price bar. */
function useSummary() {
  const config = useEditorStore((s) => s.config)!;
  const elements = useEditorStore((s) => s.doc?.elements ?? []);
  const name = useEditorStore((s) => s.design.name);
  const orderable = !isModelGarment(config.productId);
  const product = useQuery({
    queryKey: ["product", config.productSlug],
    queryFn: () => storeApi.product(config.productSlug),
    enabled: orderable,
  });
  const p = product.data;
  return {
    orderable,
    productName: config.productName,
    name,
    counts: E.summary.counts(
      config.zones.length,
      elements.filter((e) => e.type === "logo").length,
      elements.filter((e) => e.type === "text").length,
    ),
    price: p ? formatMoney(p.basePrice, p.currency) : null,
  };
}

function SummaryCard({ onAdd, className }: { onAdd: () => void; className?: string }) {
  const s = useSummary();
  return (
    <section
      className={cn("space-y-4 rounded-2xl bg-surface p-5 shadow-lg", className)}
      data-testid="editor-summary"
      aria-label={s.productName}
    >
      <div className="space-y-1">
        <p className="type-label-s text-fg-brand">{s.productName}</p>
        <h2 className="type-display-s truncate">{s.name || s.productName}</h2>
        <p className="type-body-s text-fg-secondary">{s.counts}</p>
      </div>
      {s.orderable ? (
        <div className="flex items-center justify-between gap-3">
          <div className="type-heading-m tabular-nums" data-testid="editor-price">
            {s.price ?? <Skeleton className="h-7 w-24" />}
          </div>
          <Button size="lg" onClick={onAdd}>
            {E.summary.addToCart}
          </Button>
        </div>
      ) : (
        <div className="space-y-1 rounded-lg bg-brand-tint p-3">
          <p className="type-label-m text-fg-brand">{E.summary.designOnly}</p>
          <p className="type-body-s text-fg-secondary">{E.summary.designOnlyNote}</p>
        </div>
      )}
    </section>
  );
}

function SummaryBar({ onAdd }: { onAdd: () => void }) {
  const s = useSummary();
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line px-4 py-2">
      <div className="min-w-0">
        <p className="type-body-s truncate text-fg-secondary">{s.productName}</p>
        {s.orderable ? (
          <p className="type-heading-m tabular-nums" data-testid="editor-price">
            {s.price ?? "—"}
          </p>
        ) : (
          <p className="type-label-m text-fg-brand">{E.summary.designOnly}</p>
        )}
      </div>
      {s.orderable && (
        <Button size="lg" onClick={onAdd}>
          {E.summary.addToCart}
        </Button>
      )}
    </div>
  );
}
