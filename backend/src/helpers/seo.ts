import { config } from "@src/helpers/config";
import {
  BLOG_PATH_SEGMENT,
  type BlogLanguage,
  DEFAULT_BLOG_LANGUAGE,
} from "@src/helpers/constants";
import { trimTrailingSlashes } from "@src/helpers/url";

/** Shared helpers for the crawler-facing routes (apps/blogSeo, apps/siteSeo). */

/** Escapes a value for an HTML/XML text node or double-quoted attribute. */
export const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/**
 * Public origin of the site: always APP_BASE_URL. The client `Host` header never
 * builds a URL (it is attacker-controlled: forged canonical / sitemap links, and
 * an unbounded per-host document cache).
 */
export const siteOrigin = (): string => trimTrailingSlashes(config.app.baseUrl);

/**
 * Absolute URL of a blog article. The primary language is served at the root
 * with no prefix (matching the frontend); every other language keeps its
 * `/<language>` prefix.
 */
export const buildArticleUrl = (
  origin: string,
  language: BlogLanguage,
  slug: string,
): string =>
  language === DEFAULT_BLOG_LANGUAGE
    ? `${origin}/${BLOG_PATH_SEGMENT}/${slug}`
    : `${origin}/${language}/${BLOG_PATH_SEGMENT}/${slug}`;

/** A tiny per-key TTL cache for generated crawler documents. */
export const createTtlCache = (ttlMs: number) => {
  const entries = new Map<string, { value: string; expiresAt: number }>();

  return async (key: string, build: () => Promise<string>): Promise<string> => {
    const now = Date.now();
    const cached = entries.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const value = await build();
    entries.set(key, { value, expiresAt: now + ttlMs });
    return value;
  };
};
