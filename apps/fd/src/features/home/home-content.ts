import { cache } from "react";
import { defaultHomeContent, type HomeContentDto } from "@ums/shared";
import { storeApi } from "@/lib/api/endpoints";

/**
 * Home section text and photos from Admin › Content, loaded on the server per request so the
 * first paint already shows the published content (no swap after hydration). If the API is
 * briefly unavailable the page still renders, with the built-in defaults.
 */
export const getHomeContent = cache(async (): Promise<HomeContentDto> => {
  try {
    return await storeApi.homeContent();
  } catch (err) {
    console.error("Home: could not load site content; showing the defaults", err);
    return defaultHomeContent();
  }
});
