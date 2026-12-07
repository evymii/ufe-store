"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { validateDesignAgainstConfig, type DesignShareChoice } from "@ums/shared";
import { designsApi, type DesignShareRequest } from "@/lib/api/endpoints";
import { captureViews } from "../components/snapshot-capture";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/hooks/use-session";
import { useEditorStore } from "./editor-store";
import { writeDraft } from "./persistence";
import { t } from "@/i18n";
import { routes } from "@/lib/routes";

const LOCAL_DEBOUNCE_MS = 600;
/** Gallery preview: the front view, square JPEG. */
const PREVIEW_SIZE = 640;
const SERVER_AUTOSAVE_MS = 5000;

export function useDesignPersistence(productKey: string) {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: user } = useSession();
  const doc = useEditorStore((s) => s.doc);
  const dirty = useEditorStore((s) => s.dirty);
  const designId = useEditorStore((s) => s.design.id);
  const saving = useRef(false);

  // Local recovery draft.
  useEffect(() => {
    if (!doc || !dirty) return;
    const t = setTimeout(() => {
      const { design } = useEditorStore.getState();
      writeDraft(productKey, { doc, design, savedAt: new Date().toISOString(), synced: false });
    }, LOCAL_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [doc, dirty, productKey]);

  const save = useCallback(
    /**
     * `sharing`: the choice from the save dialog (explicit saves only; autosaves leave it).
     * Sharing publicly sends the front view as the gallery preview.
     */
    async (opts: { silent?: boolean; sharing?: DesignShareChoice } = {}) => {
      const state = useEditorStore.getState();
      const { doc: current, config, design } = state;
      if (!current || !config || saving.current) return false;
      if (!user) {
        router.push(routes.signIn(window.location.pathname + window.location.search));
        return false;
      }
      const issues = validateDesignAgainstConfig(current, config);
      if (issues.length) {
        state.setSave({ status: "error", message: issues[0]!.message });
        return false;
      }
      saving.current = true;
      state.setSave({ status: "saving" });
      try {
        const share: DesignShareRequest = opts.sharing ? { sharing: opts.sharing } : {};
        if (opts.sharing === "PUBLIC") {
          state.select(null); // no selection frame in the preview
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          share.preview = captureViews(["front"], PREVIEW_SIZE).front;
        }
        const saved = design.id
          ? await designsApi.update(design.id, design.name, current, share)
          : await designsApi.create(design.name, current, share);
        // Only mark clean if nothing changed while the request was in flight.
        if (useEditorStore.getState().doc === current) state.markClean();
        state.setDesign({
          id: saved.id,
          name: saved.name,
          sharing: saved.sharing,
          inGallery: saved.inGallery,
        });
        state.setSave({ status: "saved", at: saved.updatedAt });
        writeDraft(productKey, {
          doc: current,
          design: { id: saved.id, name: saved.name },
          savedAt: saved.updatedAt,
          synced: true,
        });
        void qc.invalidateQueries({ queryKey: ["designs"] });
        if (!design.id) {
          const url = new URL(window.location.href);
          url.searchParams.set("design", saved.id);
          router.replace(url.pathname + url.search, { scroll: false });
        }
        return true;
      } catch (err) {
        const message =
          err instanceof ApiError
            ? (err.detailLines[0] ?? err.message)
            : t.editor.notices.saveFailed;
        state.setSave({ status: "error", message });
        if (!opts.silent) state.notify(message, "error");
        return false;
      } finally {
        saving.current = false;
      }
    },
    [user, router, productKey, qc],
  );

  // Server autosave for designs that already exist.
  useEffect(() => {
    if (!user || !designId || !dirty) return;
    const t = setTimeout(() => void save({ silent: true }), SERVER_AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [doc, dirty, designId, user, save]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (useEditorStore.getState().dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  return { save, signedIn: !!user };
}
