import fs from "node:fs";
import path from "node:path";

import { config } from "@src/helpers/config";
import {
  BLOG_LANGUAGE,
  BLOG_LANGUAGES,
  BLOG_PATH_SEGMENT,
  type BlogLanguage,
  DEFAULT_BLOG_LANGUAGE,
  SSR_HEAD_ATTRIBUTE,
} from "@src/helpers/constants";
import { HTTP_STATUS } from "@src/helpers/error/constants";
import { sanitizeBlogHtml, summarizeHtml } from "@src/helpers/html";
import { logger } from "@src/helpers/logger";
import { buildArticleUrl, escapeHtml, siteOrigin } from "@src/helpers/seo";
import { apiRateLimiter } from "@src/middleware/security/rateLimit";
import type {
  CovalPressPost,
  CovalPressService,
} from "@src/services/blog/covalPressService";
import type { Express, NextFunction, Request, Response } from "express";

/**
 * Server-side SEO for the blog. The frontend is a Vite SPA served by Express, so
 * a crawler hitting /<lang>/blog/<slug> would otherwise get an empty shell. This
 * module intercepts the blog article URLs BEFORE the static middleware and
 * re-serves the built index.html with the per-article <title>, meta description,
 * canonical, Open Graph / Twitter tags, JSON-LD (BlogPosting), AND the article
 * body pre-rendered into #root — so every crawler (even those that don't run JS)
 * and every social scraper sees the real content. The crawler documents
 * (sitemap.xml, robots.txt, llms.txt) live in apps/siteSeo.ts.
 *
 * The source of truth is the external CovalPress CMS (services/blog), not a
 * local table. Only wired when FEATURE_BLOG is on. If the build's index.html is
 * absent (e.g. local dev, where the SPA runs under Vite) or CovalPress does not
 * return the post, every handler falls through to `next()` so nothing breaks.
 */

const isBlogLanguage = (value: string | undefined): value is BlogLanguage =>
  value !== undefined && (BLOG_LANGUAGES as string[]).includes(value);

const ogLocale = (language: BlogLanguage): string =>
  language === BLOG_LANGUAGE.FR ? "fr_FR" : "en_US";

export const createBlogSeo = (
  covalPress: CovalPressService,
  frontendBuildPath: string,
) => {
  const indexPath = path.join(frontendBuildPath, "index.html");

  // A frontend-only deploy rewrites build/ in place without restarting the
  // API, so the template is re-read whenever its mtime changes (same strategy
  // as the SEO manifest loader): a stale copy would point at hashed assets the
  // new build deleted. `null` when absent (local dev, where Vite serves the SPA).
  let cachedTemplate: { mtimeMs: number; template: string } | null = null;
  const readTemplate = (): string | null => {
    try {
      const { mtimeMs } = fs.statSync(indexPath);
      if (cachedTemplate?.mtimeMs !== mtimeMs) {
        cachedTemplate = {
          mtimeMs,
          template: fs.readFileSync(indexPath, "utf8"),
        };
      }
      return cachedTemplate.template;
    } catch {
      cachedTemplate = null;
      return null;
    }
  };

  const renderArticleDocument = (
    template: string,
    origin: string,
    post: CovalPressPost,
    language: BlogLanguage,
  ): string => {
    const canonical = buildArticleUrl(origin, language, post.slug);
    const title = post.meta_title ?? post.title;
    const description =
      post.meta_description ?? post.excerpt ?? summarizeHtml(post.content_html);
    // Media URLs are relative to the CMS domain, not the site's.
    const rawImage = post.og_image_url ?? post.cover_image_url;
    const image = rawImage ? covalPress.mediaUrl(rawImage) : null;

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description,
      ...(image && { image: [image] }),
      datePublished: post.published_at ?? post.created_at,
      dateModified: post.updated_at,
      author: { "@type": "Person", name: post.author_name ?? config.app.name },
      publisher: { "@type": "Organization", name: config.app.name },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      inLanguage: language,
    };
    // Escape `<` so the JSON-LD can never break out of the <script> element.
    const jsonLdScript = JSON.stringify(jsonLd).replaceAll(
      "<",
      String.raw`\u003c`,
    );

    const head = [
      `<title>${escapeHtml(title)}</title>`,
      `<meta name="description" content="${escapeHtml(description)}" />`,
      `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
      `<meta property="og:type" content="article" />`,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
      `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
      `<meta property="og:locale" content="${ogLocale(language)}" />`,
      image
        ? `<meta property="og:image" content="${escapeHtml(image)}" />`
        : "",
      `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}" />`,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
      image
        ? `<meta name="twitter:image" content="${escapeHtml(image)}" />`
        : "",
      `<script type="application/ld+json">${jsonLdScript}</script>`,
    ]
      .filter(Boolean)
      // Marked so the SPA drops them on boot (its SeoHead re-renders them).
      .map((tag) =>
        tag.replace(
          /^<(\w+)/,
          (_match, tagName: string) => `<${tagName} ${SSR_HEAD_ATTRIBUTE}`,
        ),
      )
      .join("\n    ");

    // Pre-rendered body for non-JS crawlers. The SPA replaces #root on mount, so
    // human visitors still get the React app; only crawlers consume this.
    const coverMarkup = image
      ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(post.cover_image_alt ?? post.title)}" />`
      : "";
    const excerptMarkup = post.excerpt
      ? `<p>${escapeHtml(post.excerpt)}</p>`
      : "";
    // The CMS sanitizes on write; re-sanitize anyway before inlining remote HTML
    // into our own origin's document (defence in depth).
    const prerender = `<article><h1>${escapeHtml(post.title)}</h1>${coverMarkup}${excerptMarkup}${sanitizeBlogHtml(post.content_html)}</article>`;

    let html = template;
    html = html.replace(/<html\b[^>]*>/i, () => `<html lang="${language}">`);
    // Drop the template's static <title> and its crawler-fallback tags
    // (`data-ssr`) so ours are the only ones.
    html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, "");
    html = html.replace(
      new RegExp(String.raw`<meta ${SSR_HEAD_ATTRIBUTE}\b[^>]*>\s*`, "gi"),
      "",
    );
    // Replacement FUNCTIONS: a string replacement would interpret `$&` / `$'`
    // sequences appearing in the title or the article body.
    html = html.replace(/<\/head>/i, () => `    ${head}\n  </head>`);
    html = html.replace(
      /<div id="root">\s*<\/div>/i,
      () => `<div id="root">${prerender}</div>`,
    );
    return html;
  };

  const handleArticle = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const langParam =
        typeof req.params.lang === "string" ? req.params.lang : undefined;
      // `/lang/blog/slug` with an unsupported lang isn't ours — let it fall
      // through. `/blog/slug` (no lang) defaults to the primary language.
      if (langParam !== undefined && !isBlogLanguage(langParam)) {
        next();
        return;
      }
      const slug = typeof req.params.slug === "string" ? req.params.slug : "";
      // The primary language lives at the root: a `/<default>/blog/<slug>` URL
      // is the legacy/duplicate of the unprefixed canonical, so 301 it there so
      // only `/blog/<slug>` is ever served with a 200.
      if (langParam === DEFAULT_BLOG_LANGUAGE) {
        res.redirect(301, `/${BLOG_PATH_SEGMENT}/${slug}`);
        return;
      }
      const language: BlogLanguage = isBlogLanguage(langParam)
        ? langParam
        : DEFAULT_BLOG_LANGUAGE;

      const template = readTemplate();
      if (template === null) {
        next();
        return;
      }

      const post = await covalPress.getPublishedPost(slug, language);
      if (post === null) {
        // Unknown/unpublished slug or CMS unavailable → let the SPA render.
        next();
        return;
      }

      res
        .status(HTTP_STATUS.OK)
        .type("html")
        .send(renderArticleDocument(template, siteOrigin(), post, language));
    } catch (error) {
      logger.error("Blog SEO render failed", { error });
      next();
    }
  };

  return { handleArticle };
};

/**
 * Wires the blog SEO routes onto the app. MUST be called after the API routes
 * and BEFORE `express.static` + the SPA catch-all, so article URLs are served
 * with their server-rendered <head> and body instead of the bare shell.
 */
export const registerBlogSeo = (
  app: Express,
  covalPress: CovalPressService,
  frontendBuildPath: string,
): void => {
  const { handleArticle } = createBlogSeo(covalPress, frontendBuildPath);

  // These routes live outside the /api router, so attach the API rate limiter
  // explicitly — otherwise they would be un-throttled public endpoints that each
  // trigger a CovalPress read.
  app.get(`/${BLOG_PATH_SEGMENT}/:slug`, apiRateLimiter, handleArticle);
  app.get(`/:lang/${BLOG_PATH_SEGMENT}/:slug`, apiRateLimiter, handleArticle);
};
