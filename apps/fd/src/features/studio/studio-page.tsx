"use client";

import { Suspense, useRef } from "react";
import Link from "next/link";
import * as THREE from "three";
import { useQuery } from "@tanstack/react-query";
import { useFrame } from "@react-three/fiber";
import { Bounds, PerspectiveCamera, View } from "@react-three/drei";
import { formatMoney, type StudioGarmentDto } from "@ums/shared";
import { Badge } from "@/components/ui/badge";
import { Canvas3D } from "@/components/three/canvas-3d";
import { storeApi } from "@/lib/api/endpoints";
import { routes } from "@/lib/routes";
import { t } from "@/i18n";
import { PreviewModel, StudioLighting } from "@/features/products/product-preview-3d";
import { studioGarmentsQuery } from "@/features/editor/garment-switcher";

const S = t.studio;

/** A garment turning slowly on its own, so every card in the grid shows it from all sides. */
function Turntable({ children }: { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.35;
  });
  return <group ref={group}>{children}</group>;
}

function GarmentCard({ garment }: { garment: StudioGarmentDto }) {
  const config = useQuery({
    queryKey: ["configuration", garment.slug],
    queryFn: () => storeApi.configuration(garment.slug),
    staleTime: 5 * 60_000,
  });
  const front = config.data?.model.cameraPresets.front;
  return (
    <Link
      href={routes.editor(garment.slug)}
      aria-label={S.open(garment.name)}
      className="group flex flex-col gap-3"
    >
      <div className="relative aspect-[296/340] overflow-hidden rounded-lg bg-canvas">
        {config.data && front && (
          <View className="absolute inset-0 transition duration-500 group-hover:scale-[1.03]">
            <PerspectiveCamera makeDefault position={front.position} fov={30} />
            <StudioLighting />
            <Suspense fallback={null}>
              <Bounds fit clip observe margin={1.1}>
                <Turntable>
                  <PreviewModel config={config.data} />
                </Turntable>
              </Bounds>
            </Suspense>
          </View>
        )}
        {!config.data && <div className="absolute inset-0 animate-pulse bg-canvas" aria-hidden />}
        <div className="absolute bottom-3 left-3 z-10">
          <Badge variant="tag">{t.product.tag3d}</Badge>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="type-label-l truncate text-fg">{garment.name}</span>
        <span className="type-body-m text-fg-secondary tabular-nums">
          {garment.product
            ? formatMoney(garment.product.basePrice, garment.product.currency)
            : S.designOnly}
        </span>
      </div>
    </Link>
  );
}

function GarmentCardSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[296/340] animate-pulse rounded-lg bg-canvas" />
      <div className="h-5 w-2/3 animate-pulse rounded-sm bg-canvas" />
    </div>
  );
}

/**
 * `/studio`, the start of designing: every studio garment in the shop's card grid, each a live 3D
 * turntable. One shared canvas draws all of them (drei `View`), so the page stays within the
 * browser's WebGL limits however many models there are. A card opens the editor on that garment.
 */
export function StudioPage() {
  const root = useRef<HTMLDivElement>(null!);
  const garments = useQuery(studioGarmentsQuery);
  const list = garments.data ?? [];

  return (
    <div ref={root} className="relative mx-auto max-w-7xl px-4 py-10 max-lg:py-5 sm:px-6">
      <div className="mb-6 flex flex-col gap-1 max-lg:mb-4">
        <h1 className="type-display-m">{S.title}</h1>
        <p className="type-body-m max-w-2xl text-fg-secondary">{S.lead}</p>
      </div>

      {garments.isError ? (
        <p className="type-body-m text-fg-secondary">{t.common.loadFailed}</p>
      ) : !garments.isLoading && list.length === 0 ? (
        <p className="type-body-m text-fg-secondary">{S.empty}</p>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 max-lg:gap-x-3 max-lg:gap-y-5 md:grid-cols-3 lg:grid-cols-4">
          {garments.isLoading
            ? Array.from({ length: 4 }, (_, i) => <GarmentCardSkeleton key={i} />)
            : list.map((g) => <GarmentCard key={g.slug} garment={g} />)}
        </div>
      )}

      <Canvas3D
        eventSource={root}
        dpr={[1, 1.5]}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        style={{ position: "fixed", inset: 0, pointerEvents: "none" }}
      >
        <View.Port />
      </Canvas3D>
    </div>
  );
}
