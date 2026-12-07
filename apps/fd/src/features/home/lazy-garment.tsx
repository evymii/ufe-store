"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import dynamic from "next/dynamic";
import type { ProductConfiguration } from "@ums/shared";

const ProductPreview3D = dynamic(
  () => import("@/features/products/product-preview-3d").then((m) => m.ProductPreview3D),
  { ssr: false },
);

/**
 * True while `ref` is within one viewport of the screen. 3D stages mount only then, so the page
 * keeps at most one or two live WebGL contexts and stays smooth on phones.
 */
export function useNearViewport(ref: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(!!entry?.isIntersecting), {
      rootMargin: "100% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return near;
}

/** The real GLB garment (never a drawing), mounted only while its section is near the viewport. */
export function LazyGarment({
  config,
  zoneColors,
  interactive = true,
  autoRotate = false,
}: {
  config: ProductConfiguration | undefined;
  zoneColors?: Record<string, string>;
  interactive?: boolean;
  autoRotate?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref);

  return (
    <div ref={ref} className="size-full">
      {near && config && (
        <ProductPreview3D
          config={config}
          zoneColors={zoneColors}
          autoRotate={autoRotate}
          controls={interactive}
        />
      )}
    </div>
  );
}
