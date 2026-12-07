import type { ImageLoader } from "next/image";
import type { SiteImageDto } from "@ums/shared";

const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;

/**
 * Cloudinary resizes on its own CDN: the width Next asks for goes into the delivery URL (in place
 * of the API's plain `f_auto,q_auto`), so no image passes through the Next optimiser.
 */
const cloudinaryLoader: ImageLoader = ({ src, width, quality }) =>
  src.replace(
    /\/image\/upload\/(?:f_auto,q_auto\/)?/,
    `/image/upload/f_auto,q_${quality ?? "auto"},c_limit,w_${width}/`,
  );

/**
 * `next/image` source props for an image from Admin › Content: built-in photos (same-origin
 * paths) go through Next's optimiser, Cloudinary uploads are resized by Cloudinary, and any
 * other upload (the API's local disk storage in development) is served as stored.
 */
export function siteImageSource(img: SiteImageDto): {
  src: string;
  width: number;
  height: number;
  loader?: ImageLoader;
  unoptimized?: boolean;
} {
  const base = { src: img.url, width: img.width || 1, height: img.height || 1 };
  if (img.url.startsWith("/")) return base;
  if (CLOUDINARY.test(img.url)) return { ...base, loader: cloudinaryLoader };
  return { ...base, unoptimized: true };
}
