"use client";

import { useEffect, useState } from "react";
import type { DesignElement, ProductConfiguration } from "@ums/shared";
import {
  acquireTexture,
  createLogoTexture,
  createTextTexture,
  releaseTexture,
  textKey,
  type SizedTexture,
} from "../lib/textures";

/**
 * Resolves the GPU texture for an element, sharing identical textures between elements and
 * disposing them when no longer used. Colour/size/rotation changes do not rebuild textures.
 */
export function useElementTexture(element: DesignElement, config: ProductConfiguration) {
  let key: string | null = null;
  let factory: (() => Promise<SizedTexture>) | null = null;

  if (element.type === "logo") {
    const logo = config.logos.find((l) => l.id === element.logoId);
    if (logo) {
      key = `logo|${logo.url}`;
      factory = () => createLogoTexture(logo.url, logo.aspectRatio);
    }
  } else {
    const font = config.fonts.find((f) => f.id === element.fontId);
    if (font) {
      const spec = {
        text: element.text,
        font,
        letterSpacing: element.letterSpacing,
        lineHeight: element.lineHeight,
        align: element.align,
      };
      key = textKey(spec);
      factory = () => createTextTexture(spec);
    }
  }

  const [state, setState] = useState<{ key: string; value: SizedTexture } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key || !factory) return;
    let alive = true;
    acquireTexture(key, factory)
      .then((value) => {
        if (alive) {
          setState({ key, value });
          setError(null);
        }
      })
      .catch((err: Error) => alive && setError(err.message));
    return () => {
      alive = false;
      releaseTexture(key);
    };
    // factory is derived from key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Keep showing the previous texture while a new one (e.g. edited text) is generated.
  return { texture: state?.value ?? null, stale: state?.key !== key, error };
}
