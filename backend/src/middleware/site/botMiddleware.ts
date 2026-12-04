import path from "node:path";

import { createJsonFileLoader } from "@src/helpers/jsonFileLoader";
import { escapeHtml, siteOrigin } from "@src/helpers/seo";
import {
  DEFAULT_LANGUAGE,
  DEFAULT_SHARE_IMAGE_PATH,
  OG_DATA_FILE,
  OG_LOCALE,
  RESERVED_EVENT_SLUGS,
  SITE_LANGUAGE,
  SITE_NAME,
  type SiteLanguage,
  SOCIAL_BOT_PATTERNS,
  VITE_MANIFEST_FILE,
} from "@src/middleware/site/siteConstants";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

const ogEntrySchema = z.object({
  slug: z.string(),
  titleFr: z.string(),
  titleEn: z.string(),
  descFr: z.string(),
  descEn: z.string(),
  imageKey: z.string().nullable(),
});
type OgEntry = z.infer<typeof ogEntrySchema>;

const ogDataSchema = z.object({
  artists: z.array(ogEntrySchema),
  events: z.array(ogEntrySchema),
});

const viteManifestSchema = z.record(
  z.string(),
  z.looseObject({ file: z.string() }),
);
type ViteManifest = z.infer<typeof viteManifestSchema>;

const isBot = (userAgent: string | undefined): boolean => {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return SOCIAL_BOT_PATTERNS.some((pattern) => ua.includes(pattern));
};

const isSiteLanguage = (value: string | undefined): value is SiteLanguage =>
  Object.values<string | undefined>(SITE_LANGUAGE).includes(value);

/** Splits "/fr/artists/cantik" into { lang: "fr", rest: "/artists/cantik" }. */
const stripLang = (pathname: string): { lang: SiteLanguage; rest: string } => {
  const parts = pathname.split("/").filter(Boolean);
  const first = parts[0];

  if (isSiteLanguage(first)) {
    return { lang: first, rest: `/${parts.slice(1).join("/")}` };
  }

  return { lang: DEFAULT_LANGUAGE, rest: pathname };
};

/**
 * Resolves a Vite source key (e.g. "src/assets/img/artists/cantik.jpg") to an
 * absolute URL through the build manifest, or falls back to the default image.
 */
const resolveImageUrl = (
  origin: string,
  manifest: ViteManifest | null,
  imageKey: string | null,
): string => {
  const entry = imageKey && manifest ? manifest[imageKey] : undefined;
  return entry
    ? `${origin}/${entry.file}`
    : `${origin}${DEFAULT_SHARE_IMAGE_PATH}`;
};

const buildOgHtml = (params: {
  title: string;
  description: string;
  imageUrl: string;
  canonicalUrl: string;
  lang: SiteLanguage;
}): string => {
  const title = escapeHtml(params.title);
  const description = escapeHtml(params.description);
  const imageUrl = escapeHtml(params.imageUrl);
  const canonicalUrl = escapeHtml(params.canonicalUrl);

  return `<!DOCTYPE html>
<html lang="${params.lang}">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <link rel="canonical" href="${canonicalUrl}" />
  <meta property="og:site_name" content="${SITE_NAME}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="${OG_LOCALE[params.lang]}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${imageUrl}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${imageUrl}" />
</head>
<body></body>
</html>`;
};

/**
 * Social media crawlers never run JavaScript, so the SPA shell would give
 * every artist and event page the same generic preview. This middleware
 * answers them with a minimal HTML document carrying the page's own Open
 * Graph tags, built from `build/og-data.json` (frontend/scripts/generate-og-data.mjs)
 * and the Vite manifest that maps image sources to their hashed filenames.
 */
export const createBotMiddleware = (frontendBuildPath: string) => {
  const loadOgData = createJsonFileLoader(
    path.join(frontendBuildPath, OG_DATA_FILE),
    ogDataSchema,
  );
  const loadManifest = createJsonFileLoader(
    path.join(frontendBuildPath, VITE_MANIFEST_FILE),
    viteManifestSchema,
  );

  const findEntry = (rest: string): OgEntry | undefined => {
    const ogData = loadOgData();
    if (!ogData) return undefined;

    const artistSlug = /^\/artists\/([^/]+)\/?$/.exec(rest)?.[1];
    if (artistSlug) {
      return ogData.artists.find((artist) => artist.slug === artistSlug);
    }

    const eventSlug = /^\/events\/([^/]+)\/?$/.exec(rest)?.[1];
    if (eventSlug && !RESERVED_EVENT_SLUGS.includes(eventSlug)) {
      return ogData.events.find((event) => event.slug === eventSlug);
    }

    return undefined;
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!isBot(req.headers["user-agent"])) {
      next();
      return;
    }

    const { lang, rest } = stripLang(req.path);
    const entry = findEntry(rest);
    if (!entry) {
      next();
      return;
    }

    const isEnglish = lang === SITE_LANGUAGE.EN;
    const origin = siteOrigin();
    res.type("html").send(
      buildOgHtml({
        title: isEnglish ? entry.titleEn : entry.titleFr,
        description: isEnglish ? entry.descEn : entry.descFr,
        imageUrl: resolveImageUrl(origin, loadManifest(), entry.imageKey),
        canonicalUrl: `${origin}${req.path}`,
        lang,
      }),
    );
  };
};
