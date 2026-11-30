"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { ProductConfiguration } from "@ums/shared";

const ProductPreview3D = dynamic(
  () => import("@/features/products/product-preview-3d").then((m) => m.ProductPreview3D),
  { ssr: false },
);

/**
 * The real GLB garment (never a drawing), mounted only while its section is near the viewport so
 * the page keeps at most one or two live WebGL contexts and stays smooth on phones.
 */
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
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(!!entry?.isIntersecting), {
      rootMargin: "100% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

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
