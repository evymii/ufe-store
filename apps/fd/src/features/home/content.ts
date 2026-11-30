/**
 * Marketing media and editorial content for Home. Everything here is supplied by the university
 * (photos, video, student quotes); until it is, sections show neutral placeholders. A CMS / site
 * content endpoint can replace this file later without touching the sections.
 */
export interface VideoSource {
  /** Landscape 16:9 for desktop, portrait 9:16 for phones (Figma notes). MP4 H.264, muted loop. */
  desktop: string;
  mobile: string;
  poster: string;
}

export interface CampusStory {
  video: string | null;
  poster: string | null;
  quote: string;
  name: string;
  programme: string;
}

export const homeMedia: {
  heroVideo: VideoSource | null;
  closeUpPhoto: string | null;
  packagedPhoto: string | null;
} = {
  heroVideo: null,
  closeUpPhoto: null,
  packagedPhoto: null,
};

/**
 * Figma marks these quotes as "sample text: replace with a real student quote". They are shown
 * in development to review the layout and never in production until real ones are supplied.
 */
const SAMPLE_STORIES: CampusStory[] = [
  {
    video: null,
    poster: null,
    quote: "“Өдөр бүр өмсдөг. Олон угаасан ч өнгө нь хэвээрээ.”",
    name: "Оюутны нэр",
    programme: "Хөтөлбөр · Курс",
  },
  {
    video: null,
    poster: null,
    quote: "“Ангиараа ижил загвар хийлгэсэн. Яг 3D дээр харсан шигээ ирсэн.”",
    name: "Оюутны нэр",
    programme: "Хөтөлбөр · Курс",
  },
];

export const campusStories: CampusStory[] =
  process.env.NODE_ENV === "production" ? [] : SAMPLE_STORIES;
