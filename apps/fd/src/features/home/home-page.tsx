"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { HomeContentDto } from "@ums/shared";
import { storeApi } from "@/lib/api/endpoints";
import { flags } from "@/lib/flags";
import { Hero } from "./hero";
import { ScrollStory } from "./scroll-story";
import { YourTurn } from "./your-turn";
import { CloseUp } from "./close-up";
import { Collections } from "./collections";
import { SharedDesigns } from "./shared-designs";
import { Ending } from "./ending";
import { Featured, OrderCheck } from "./sections";
import { Mission } from "./mission";
import { ScrollMotion } from "./motion";

/** Up to four customisable garments feed the story and the "Your turn" picker. */
const MAX_PICKER_GARMENTS = 4;

/** Home, top to bottom as in Figma "Home · Desktop 1440" / "Home · Mobile 390". */
/**
 * `content` is the section text and photography from Admin › Content (loaded on the server);
 * products and the 3D configuration load here, client-side.
 */
export function HomePage({ content }: { content: HomeContentDto }) {
  const catalogue = useQuery({
    queryKey: ["products", { pageSize: 24 }],
    queryFn: () => storeApi.products({ pageSize: 24 }),
  });
  const customisable = useMemo(
    () => (catalogue.data?.data ?? []).filter((p) => p.customizable).slice(0, MAX_PICKER_GARMENTS),
    [catalogue.data],
  );
  // The story stars the first hoodie (the garment with the most zones), else the first garment.
  const storyProduct =
    customisable.find((p) => p.category.slug === "hoodies") ?? customisable[0] ?? null;
  const storyConfig = useQuery({
    queryKey: ["configuration", storyProduct?.slug],
    queryFn: () => storeApi.configuration(storyProduct!.slug),
    enabled: !!storyProduct,
    staleTime: 5 * 60_000,
  });

  return (
    <ScrollMotion>
      <Hero content={content.hero} />
      <ScrollStory content={content.story} config={storyConfig.data} />
      <CloseUp content={content.closeUp} />
      <YourTurn content={content.yourTurn} products={customisable} loading={catalogue.isLoading} />
      <Collections content={content.collections} />
      {flags.sharedDesigns && <SharedDesigns />}
      <Featured content={content.featured} />
      <Mission content={content.mission} />
      <Ending content={content.ending} />
      <OrderCheck content={content.track} />
    </ScrollMotion>
  );
}
