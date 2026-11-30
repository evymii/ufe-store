"use client";

import { designDocumentSchema, type DesignDocument } from "@ums/shared";

/**
 * Local crash/refresh recovery. A draft is written on every change (debounced) and offered back
 * when the editor re-opens with newer unsaved work. Server saves remain the source of truth.
 */
export interface LocalDraft {
  doc: DesignDocument;
  design: { id: string | null; name: string };
  savedAt: string;
  synced: boolean;
}

const key = (productId: string) => `ums:editor:draft:${productId}`;

export function readDraft(productId: string): LocalDraft | null {
  try {
    const raw = window.localStorage.getItem(key(productId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalDraft;
    const doc = designDocumentSchema.safeParse(parsed.doc);
    return doc.success ? { ...parsed, doc: doc.data } : null;
  } catch {
    return null;
  }
}

export function writeDraft(productId: string, draft: LocalDraft) {
  try {
    window.localStorage.setItem(key(productId), JSON.stringify(draft));
  } catch {
    // Storage full or unavailable (private mode) — recovery is best-effort.
  }
}

export function clearDraft(productId: string) {
  try {
    window.localStorage.removeItem(key(productId));
  } catch {
    /* ignore */
  }
}
