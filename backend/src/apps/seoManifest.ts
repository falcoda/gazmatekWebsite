import fs from "node:fs";
import path from "node:path";

import {
  SEO_MANIFEST_FILE,
  SEO_MANIFEST_VERSION,
} from "@src/helpers/constants";
import { logger } from "@src/helpers/logger";
import { trimTrailingSlashes } from "@src/helpers/url";
import { z } from "zod";

/**
 * Contract of `build/seo-manifest.json`, produced by the frontend build
 * (`frontend/scripts/prerender.ts`). It lists the pre-rendered public pages and
 * the crawl-disallowed paths, so the frontend's page registry stays the single
 * source of truth for sitemap.xml, robots.txt and llms.txt.
 */
const seoManifestSchema = z.object({
  version: z.literal(SEO_MANIFEST_VERSION),
  site: z.object({
    name: z.string(),
    url: z.string(),
    description: z.string(),
    defaultLanguage: z.string(),
  }),
  pages: z.array(
    z.object({
      page: z.string(),
      language: z.string(),
      path: z.string().startsWith("/"),
      // Relative file under the build dir; never allowed to climb out of it.
      file: z
        .string()
        .regex(/^[\w\-/]+\.html$/)
        .refine((file) => !file.split("/").includes(".."), {
          message: "file must stay inside the build directory",
        }),
      title: z.string(),
      description: z.string(),
      alternates: z.record(z.string(), z.string()),
    }),
  ),
  disallow: z.array(z.string().startsWith("/")),
});

export type SeoManifest = z.infer<typeof seoManifestSchema>;
export type SeoManifestPage = SeoManifest["pages"][number];

/** `/en/` and `/en` address the same page. */
export const normalizeSeoPath = (urlPath: string): string =>
  trimTrailingSlashes(urlPath) || "/";

/**
 * Returns a loader for the manifest. It re-reads the file only when its mtime
 * changes, so a frontend-only deploy (which rewrites build/) is picked up
 * without restarting the API. Resolves to `null` when the manifest is absent
 * (local dev, where Vite serves the SPA) or invalid — callers then degrade to
 * the pre-GEO behaviour instead of failing.
 */
export const createSeoManifestLoader = (frontendBuildPath: string) => {
  const manifestPath = path.join(frontendBuildPath, SEO_MANIFEST_FILE);
  let cached: { mtimeMs: number; manifest: SeoManifest | null } | null = null;

  return (): SeoManifest | null => {
    let mtimeMs: number;
    try {
      mtimeMs = fs.statSync(manifestPath).mtimeMs;
    } catch {
      return null;
    }

    if (cached?.mtimeMs === mtimeMs) {
      return cached.manifest;
    }

    let manifest: SeoManifest | null = null;
    try {
      const raw: unknown = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      manifest = seoManifestSchema.parse(raw);
    } catch (error) {
      logger.warn("Ignoring invalid SEO manifest", { manifestPath, error });
    }
    cached = { mtimeMs, manifest };
    return manifest;
  };
};
