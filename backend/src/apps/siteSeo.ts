import path from "node:path";

import {
  createSeoManifestLoader,
  normalizeSeoPath,
  type SeoManifest,
  type SeoManifestPage,
} from "@src/apps/seoManifest";
import { config } from "@src/helpers/config";
import {
  AI_TRAINING_CRAWLERS,
  API_PREFIX,
  BLOG_LANGUAGES,
  CRAWLABLE_API_PATHS,
  LLMS_TXT_POSTS_PER_LANGUAGE,
  ROOT_PATH,
  SEO_DOCUMENT_CACHE_TTL_MS,
  SEO_ROUTE,
} from "@src/helpers/constants";
import { HTTP_STATUS } from "@src/helpers/error/constants";
import {
  buildArticleUrl,
  createTtlCache,
  escapeHtml,
  siteOrigin,
} from "@src/helpers/seo";
import { apiRateLimiter } from "@src/middleware/security/rateLimit";
import type { CovalPressService } from "@src/services/blog/covalPressService";
import type { Express, NextFunction, Request, Response } from "express";

/**
 * Site-wide SEO + GEO (generative-engine optimisation) for crawlers:
 *
 * - pre-rendered public pages: the frontend build renders every indexable page
 *   to static HTML (build/prerendered/…); serving it instead of the empty SPA
 *   shell lets crawlers that never run JavaScript — most AI crawlers — read the
 *   real content;
 * - `sitemap.xml`: those pages (with hreflang alternates) + published articles
 *   (read from CovalPress when FEATURE_BLOG is on);
 * - `robots.txt`: disallows the API and private pages, optionally blocks
 *   model-training crawlers (SEO_BLOCK_AI_TRAINING), links the sitemap;
 * - `llms.txt` (llmstxt.org): a Markdown map of the site for LLMs.
 *
 * Page data comes from `build/seo-manifest.json` (see apps/seoManifest.ts). With
 * no manifest (local dev) the documents fall back to the blog-only content and
 * the page middleware falls through to the SPA. With the blog disabled
 * (`covalPress` is null) the documents list the pages only.
 */

const HTML_CACHE_CONTROL = "no-cache";
const DOCUMENT_CACHE_CONTROL = "public, max-age=60";

const pageUrl = (origin: string, urlPath: string): string =>
  `${origin}${urlPath}`;

const findPage = (
  manifest: SeoManifest,
  urlPath: string,
): SeoManifestPage | undefined => {
  const target = normalizeSeoPath(urlPath);
  return manifest.pages.find((page) => normalizeSeoPath(page.path) === target);
};

// Markdown link text must not break out of the `[…]` brackets.
const mdText = (value: string): string =>
  value.replaceAll(/[[\]]/g, "").replaceAll(/\s+/g, " ").trim();

const mdLink = (
  title: string,
  url: string,
  description?: string | null,
): string => {
  const suffix = description ? `: ${mdText(description)}` : "";
  return `- [${mdText(title)}](${url})${suffix}`;
};

// 1 when only `b` is the default language, -1 when only `a` is, else 0.
const defaultLanguageFirst =
  (defaultLanguage: string | undefined) =>
  (a: string, b: string): number =>
    Number(b === defaultLanguage) - Number(a === defaultLanguage);

export const createSiteSeo = (
  frontendBuildPath: string,
  covalPress: CovalPressService | null,
) => {
  const loadManifest = createSeoManifestLoader(frontendBuildPath);
  const cached = createTtlCache(SEO_DOCUMENT_CACHE_TTL_MS);

  const handlePrerenderedPage = (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    const manifest = loadManifest();
    if (!manifest) {
      next();
      return;
    }

    // The primary language lives at the root: `/<default>/…` is a legacy
    // duplicate, 301 it to the canonical unprefixed URL server-side (the SPA
    // only redirects in JavaScript, which most crawlers never run).
    const defaultPrefix = `/${manifest.site.defaultLanguage}`;
    if (
      req.path === defaultPrefix ||
      req.path.startsWith(`${defaultPrefix}/`)
    ) {
      const query = req.originalUrl.slice(req.path.length);
      // Collapse leading slashes/backslashes: `/fr//evil.example` must never
      // become a protocol-relative redirect to another host.
      const target = `/${req.path.slice(defaultPrefix.length).replace(/^[/\\]+/, "")}`;
      res.redirect(301, `${target}${query.startsWith("?") ? query : ""}`);
      return;
    }

    const page = findPage(manifest, req.path);
    if (!page) {
      next();
      return;
    }

    res.set("Cache-Control", HTML_CACHE_CONTROL);
    // Express types the callback error as always set; it is undefined on success.
    res.sendFile(
      path.resolve(frontendBuildPath, page.file),
      (error?: Error) => {
        if (error) next();
      },
    );
  };

  const buildRobots = (origin: string): string => {
    const manifest = loadManifest();
    const lines = [
      "User-agent: *",
      "Allow: /",
      ...CRAWLABLE_API_PATHS.map((allowed) => `Allow: ${allowed}`),
      `Disallow: ${API_PREFIX}/`,
      ...(manifest?.disallow ?? []).map(
        (disallowed) => `Disallow: ${disallowed}`,
      ),
    ];

    if (config.seo.blockAiTraining) {
      // A crawler matching a named group ignores the `*` group entirely.
      lines.push(
        "",
        ...AI_TRAINING_CRAWLERS.map((agent) => `User-agent: ${agent}`),
        "Disallow: /",
      );
    }

    lines.push("", `Sitemap: ${origin}${SEO_ROUTE.SITEMAP}`, "");
    return lines.join("\n");
  };

  const buildSitemap = async (origin: string): Promise<string> => {
    const manifest = loadManifest();
    const pageEntries = (manifest?.pages ?? []).map((page) => {
      const alternates = Object.entries(page.alternates).map(
        ([language, href]) =>
          `    <xhtml:link rel="alternate" hreflang="${escapeHtml(language)}" href="${escapeHtml(pageUrl(origin, href))}" />`,
      );
      const defaultHref = manifest?.site.defaultLanguage
        ? page.alternates[manifest.site.defaultLanguage]
        : undefined;
      if (defaultHref) {
        alternates.push(
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(pageUrl(origin, defaultHref))}" />`,
        );
      }
      return [
        "  <url>",
        `    <loc>${escapeHtml(pageUrl(origin, page.path))}</loc>`,
        ...alternates,
        "  </url>",
      ].join("\n");
    });

    const articleEntries: string[] = [];
    if (covalPress) {
      for (const language of BLOG_LANGUAGES) {
        const posts = await covalPress.listAllPublished(language);
        for (const post of posts) {
          articleEntries.push(
            [
              "  <url>",
              `    <loc>${escapeHtml(buildArticleUrl(origin, language, post.slug))}</loc>`,
              `    <lastmod>${escapeHtml(post.updated_at)}</lastmod>`,
              "  </url>",
            ].join("\n"),
          );
        }
      }
    }

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      ...pageEntries,
      ...articleEntries,
      "</urlset>",
      "",
    ].join("\n");
  };

  const buildLlmsTxt = async (origin: string): Promise<string> => {
    const manifest = loadManifest();
    const defaultLanguage = manifest?.site.defaultLanguage;
    const home = manifest?.pages.find(
      (page) =>
        normalizeSeoPath(page.path) === ROOT_PATH &&
        page.language === defaultLanguage,
    );
    const name = manifest?.site.name ?? config.app.name;
    const summary = home?.description || manifest?.site.description;

    const sections: string[] = [`# ${mdText(name)}`];
    if (summary) {
      sections.push(`> ${mdText(summary)}`);
    }

    // Default language first, then the others.
    const languages = BLOG_LANGUAGES.toSorted(
      defaultLanguageFirst(defaultLanguage),
    );

    for (const language of languages) {
      const pages = (manifest?.pages ?? []).filter(
        (page) => page.language === language,
      );
      if (pages.length > 0) {
        sections.push(
          [
            `## Pages (${language})`,
            "",
            ...pages.map((page) =>
              mdLink(page.title, pageUrl(origin, page.path), page.description),
            ),
          ].join("\n"),
        );
      }

      const latest = covalPress
        ? await covalPress.listPublished(
            language,
            1,
            LLMS_TXT_POSTS_PER_LANGUAGE,
          )
        : null;
      const posts = latest?.data ?? [];
      if (posts.length > 0) {
        sections.push(
          [
            `## Blog (${language})`,
            "",
            ...posts.map((post) =>
              mdLink(
                post.title,
                buildArticleUrl(origin, language, post.slug),
                post.excerpt,
              ),
            ),
          ].join("\n"),
        );
      }
    }

    sections.push(
      [
        "## Optional",
        "",
        mdLink("Sitemap", `${origin}${SEO_ROUTE.SITEMAP}`),
      ].join("\n"),
    );

    return `${sections.join("\n\n")}\n`;
  };

  const handleRobots = (_req: Request, res: Response): void => {
    res
      .status(HTTP_STATUS.OK)
      .type("text/plain")
      .send(buildRobots(siteOrigin()));
  };

  const handleSitemap = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const origin = siteOrigin();
      const xml = await cached(`sitemap:${origin}`, () => buildSitemap(origin));
      res
        .status(HTTP_STATUS.OK)
        .type("application/xml")
        .set("Cache-Control", DOCUMENT_CACHE_CONTROL)
        .send(xml);
    } catch (error) {
      next(error);
    }
  };

  const handleLlmsTxt = async (
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const origin = siteOrigin();
      const body = await cached(`llms:${origin}`, () => buildLlmsTxt(origin));
      res
        .status(HTTP_STATUS.OK)
        // text/plain (not text/markdown, which some browsers download instead
        // of displaying); Express appends `charset=utf-8` to the string body.
        .type("text/plain")
        .set("Cache-Control", DOCUMENT_CACHE_CONTROL)
        .send(body);
    } catch (error) {
      next(error);
    }
  };

  return { handlePrerenderedPage, handleRobots, handleSitemap, handleLlmsTxt };
};

/**
 * Wires the crawler documents and the pre-rendered pages. MUST be called after
 * the API routes and BEFORE `express.static` + the SPA catch-all — otherwise
 * express.static would answer `/` with the bare index.html shell.
 */
export const registerSiteSeo = (
  app: Express,
  frontendBuildPath: string,
  covalPress: CovalPressService | null,
): void => {
  const { handlePrerenderedPage, handleRobots, handleSitemap, handleLlmsTxt } =
    createSiteSeo(frontendBuildPath, covalPress);
  const loadManifest = createSeoManifestLoader(frontendBuildPath);

  // Without a pre-render manifest (the gazmatek frontend ships its own
  // robots.txt and sitemap.xml from frontend/public, generated at build), the
  // generated documents would only list blog posts: let express.static serve
  // the frontend files instead.
  const whenManifest =
    (handler: (req: Request, res: Response, next: NextFunction) => unknown) =>
    (req: Request, res: Response, next: NextFunction): void => {
      if (!loadManifest()) {
        next();
        return;
      }
      void handler(req, res, next);
    };

  // Outside the /api router, so attach the API rate limiter explicitly:
  // sitemap.xml and llms.txt read the blog from CovalPress.
  app.get(SEO_ROUTE.ROBOTS, apiRateLimiter, whenManifest(handleRobots));
  app.get(SEO_ROUTE.SITEMAP, apiRateLimiter, whenManifest(handleSitemap));
  app.get(SEO_ROUTE.LLMS, apiRateLimiter, whenManifest(handleLlmsTxt));
  app.get(/.*/, handlePrerenderedPage);
};
