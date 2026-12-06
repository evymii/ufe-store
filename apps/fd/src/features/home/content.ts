import type { StaticImageData } from "next/image";
import blueDesktop from "../../../public/herodesktopsize/blue.png";
import ceanDesktop from "../../../public/herodesktopsize/cean.png";
import whiteDesktop from "../../../public/herodesktopsize/white.png";
import blueMobile from "../../../public/heromobilesize/blue.png";
import ceanMobile from "../../../public/heromobilesize/cean.png";
import whiteMobile from "../../../public/heromobilesize/white.png";

/**
 * Marketing media and editorial content for Home. Everything here is supplied by the university
 * (photos, video, student quotes); until it is, sections show neutral placeholders. A CMS / site
 * content endpoint can replace this file later without touching the sections.
 */
/**
 * One hero background, art-directed: a landscape crop for desktop (Figma frame 1440 × 760) and a
 * portrait crop for phones (390 × 660). Static imports give each file a content-hashed URL and
 * its real size, so replacing a photo under the same name shows up without stale caches.
 */
export interface HeroSlide {
  desktop: StaticImageData;
  mobile: StaticImageData;
}

/** Hero backgrounds, shown in this order; each stays up for `heroSlideMs`. */
export const heroSlides: HeroSlide[] = [
  { desktop: blueDesktop, mobile: blueMobile },
  { desktop: ceanDesktop, mobile: ceanMobile },
  { desktop: whiteDesktop, mobile: whiteMobile },
];
export const heroSlideMs = 6000;

/**
 * The two packed products of the "Өмсөхөд бэлэн." ending, left then right: transparent PNG
 * cut-outs of the garment sealed in its bag (2230 × 2820, about 5.5× the 400 px desktop width).
 */
export const packagedProducts: { src: string; width: number; height: number; alt: string }[] = [
  {
    src: "/packagedproducts/hoodie.png",
    width: 2230,
    height: 2820,
    alt: "Уутанд савлагдсан цэнхэр UFE цахилгаантай худи",
  },
  {
    src: "/packagedproducts/tshirt.png",
    width: 2232,
    height: 2820,
    alt: "Уутанд савлагдсан хар UFE футболк, ирвэсийн зурагтай",
  },
];

/** One product photo in the "Чинийх." close-up gallery; `colour` names the colourway shown. */
export interface CloseUpShot {
  src: string;
  width: number;
  height: number;
  alt: string;
  colour: string;
}

const shot = (n: number, width: number, height: number, alt: string, colour: string) => ({
  src: `/replacesection/${n}.png`,
  width,
  height,
  alt,
  colour,
});

/** The big shot first, then the side cards from the top. */
export const closeUpShots: CloseUpShot[] = [
  shot(1, 1200, 1920, "Кобальт цэнхэр UFE худи өмссөн оюутан", "Кобальт"),
  shot(2, 480, 600, "Хар UFE худи өмссөн оюутан", "Хар"),
  shot(3, 480, 600, "Цагаан UFE худи, цэнхэр бичээстэй", "Цагаан"),
  shot(4, 480, 600, "Ногоон UFE худи өмссөн оюутан", "Ногоон"),
];

/**
 * Collections card-stack photography (product on the studio backdrop), keyed by category slug;
 * `featured` is the "Сарын онцлох" card. Files are 1840 × 2400 (4× the 460 × 600 desktop card).
 * Categories without an entry keep their tone and garment icon.
 */
const collectionImage = (name: string) => ({
  src: `/collectionsection/${name}.png`,
  width: 1840,
  height: 2400,
});

export const collectionImages: Record<string, { src: string; width: number; height: number }> = {
  hoodies: collectionImage("hoodies"),
  "t-shirts": collectionImage("tshirts"),
  accessories: collectionImage("accessories"),
  featured: collectionImage("highlight"),
};
