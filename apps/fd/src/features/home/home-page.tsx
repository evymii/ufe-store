"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { STORY_MODEL_SOURCE, type HomeContentDto } from "@ums/shared";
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

/**
 * Home, top to bottom as in Figma "Home · Desktop 1440" / "Home · Mobile 390". `content` is the
 * section text and photography from Admin › Content (loaded on the server); the studio's garments
 * and the 3D configuration load here, client-side.
 */
export function HomePage({ content }: { content: HomeContentDto }) {
  const studio = useQuery({ queryKey: ["studio", "garments"], queryFn: storeApi.studioGarments });
  const garments = useMemo(() => studio.data ?? [], [studio.data]);
  // The story is told on the pullover hoodie from apps/fd/public (prefer the product made from
  // it, so the story shows that product's colours and logos), else the first garment.
  const storyGarment =
    garments.find((g) => g.source === STORY_MODEL_SOURCE && g.product) ??
    garments.find((g) => g.source === STORY_MODEL_SOURCE) ??
    garments[0] ??
    null;
  const storyConfig = useQuery({
    queryKey: ["configuration", storyGarment?.slug],
    queryFn: () => storeApi.configuration(storyGarment!.slug),
    enabled: !!storyGarment,
    staleTime: 5 * 60_000,
  });

  return (
    <ScrollMotion>
      <Hero content={content.hero} />
      <ScrollStory content={content.story} config={storyConfig.data} />
      <CloseUp content={content.closeUp} />
      <YourTurn content={content.yourTurn} garments={garments} loading={studio.isLoading} />
      <Collections content={content.collections} />
      {flags.sharedDesigns && <SharedDesigns />}
      <Featured content={content.featured} />
      <Mission content={content.mission} />
      <Ending content={content.ending} />
      <OrderCheck content={content.track} />
    </ScrollMotion>
  );
}
