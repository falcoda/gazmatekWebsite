/**
 * Gazmatek-specific routing constants shared by the site middlewares
 * (canonical redirects and social media previews).
 */

export const SITE_NAME = "Gazmatek";

export const SITE_LANGUAGE = {
  FR: "fr",
  EN: "en",
} as const;
export type SiteLanguage = (typeof SITE_LANGUAGE)[keyof typeof SITE_LANGUAGE];

export const SUPPORTED_LANGUAGES: readonly string[] =
  Object.values(SITE_LANGUAGE);
export const DEFAULT_LANGUAGE: SiteLanguage = SITE_LANGUAGE.FR;

export const OG_LOCALE: Record<SiteLanguage, string> = {
  [SITE_LANGUAGE.FR]: "fr_BE",
  [SITE_LANGUAGE.EN]: "en_US",
};

/** Social share image used when a page has no image of its own. */
export const DEFAULT_SHARE_IMAGE_PATH = "/shared-thumbnail.jpg";

/** Files written by the frontend build (see frontend/scripts/generate-og-data.mjs). */
export const OG_DATA_FILE = "og-data.json";
export const VITE_MANIFEST_FILE = ".vite/manifest.json";

export const HTTP_METHOD = {
  GET: "GET",
  HEAD: "HEAD",
} as const;

/** Event slugs that are list pages, never event detail pages. */
export const RESERVED_EVENT_SLUGS: readonly string[] = ["upcoming", "archive"];

/** Flat root URLs inherited from the previous site → canonical page paths. */
export const LEGACY_FLAT_URL_MAP: Readonly<Record<string, string>> = {
  nx: "artists/n-x",
  moracid: "artists/moracid",
  "gazmatek-party-3": "events/gazmatek-party-3",
  "nocturne-ulb": "events/nocturne-ulb",
};

/** Legacy route segments → canonical route paths (may span several segments). */
export const LEGACY_SEGMENT_MAP: Readonly<Record<string, string>> = {
  "qui-sommes-nous": "about",
  artistes: "artists",
  evenements: "events",
  location: "services",
  "next-events": "events/upcoming",
  archives: "events/archive",
};

/** Legacy detail-page prefixes → canonical prefixes (followed by a slug). */
export const LEGACY_DETAIL_PREFIX_MAP: Readonly<Record<string, string>> = {
  artiste: "artists",
  evenement: "events",
};

/**
 * First path segments owned by the SPA router. Paths without a language
 * prefix are only redirected when they start with one of these, so
 * non-page routes (e.g. /facebook) are left untouched.
 */
export const KNOWN_PAGE_SEGMENTS: ReadonlySet<string> = new Set([
  "about",
  "artists",
  "events",
  "services",
  "contact",
  "shop",
  "termes-dutilisation",
  ...Object.keys(LEGACY_SEGMENT_MAP),
  ...Object.keys(LEGACY_DETAIL_PREFIX_MAP),
]);

/** Social media and link-preview crawlers that do NOT execute JavaScript. */
export const SOCIAL_BOT_PATTERNS: readonly string[] = [
  "facebookexternalhit",
  "facebot",
  "twitterbot",
  "linkedinbot",
  "whatsapp",
  "telegrambot",
  "slackbot-linkexpanding",
  "slackbot",
  "discordbot",
  "redditbot",
  "vkshare",
  "applebot",
  "ia_archiver",
  "outbrain",
  "pinterest",
  "bingpreview",
  "rogerbot",
];
