import { config } from "@src/helpers/config";
import { type BlogLanguage, COVALPRESS } from "@src/helpers/constants";
import { logger } from "@src/helpers/logger";
import { trimTrailingSlashes } from "@src/helpers/url";
import { z } from "zod";

/**
 * Read-only client for the external **CovalPress** CMS that serves the blog.
 * The backend only reads published posts, for the crawler-facing routes
 * (apps/blogSeo.ts article pages, apps/siteSeo.ts sitemap.xml + llms.txt); the
 * SPA reads the same API in the browser through the covalpress-sdk submodule.
 *
 * Every response is validated with Zod (only the fields SEO needs), so a CMS
 * shape change fails loudly here instead of leaking `undefined` into the HTML.
 * Reads never throw: an unknown slug, a rejected key, a timeout or an invalid
 * payload all resolve to `null` / `[]` and the caller falls back gracefully.
 *
 * The public key (`cp_pub_*`) is origin-locked, so each request presents
 * `Origin: <APP_BASE_URL>`, which must be one of the key's allowed domains.
 */

const timestampSchema = z.string();

const postSummarySchema = z.object({
  slug: z.string(),
  language: z.string(),
  title: z.string(),
  excerpt: z.string().nullable(),
  published_at: timestampSchema.nullable(),
  updated_at: timestampSchema,
});

const postSchema = postSummarySchema.extend({
  content_html: z.string(),
  cover_image_url: z.string().nullable(),
  cover_image_alt: z.string().nullable(),
  meta_title: z.string().nullable(),
  meta_description: z.string().nullable(),
  og_image_url: z.string().nullable(),
  author_name: z.string().nullable(),
  created_at: timestampSchema,
});

const postPageSchema = z.object({
  data: z.array(postSummarySchema),
  pagination: z.object({
    page: z.number(),
    totalPages: z.number(),
  }),
});

export type CovalPressPostSummary = z.infer<typeof postSummarySchema>;
export type CovalPressPost = z.infer<typeof postSchema>;
export type CovalPressPostPage = z.infer<typeof postPageSchema>;

export interface CovalPressServiceOptions {
  /** Bare CMS origin (`https://covalpress.example.com`), no trailing slash. */
  url: string;
  /** Origin-locked public key (`cp_pub_*`). */
  publicKey: string;
  /** Site origin presented to the CMS; must be an allowed domain of the key. */
  origin: string;
  /** Injectable for tests; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

export class CovalPressService {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: CovalPressServiceOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  /**
   * Resolves a CovalPress media URL to an absolute one. The CMS returns
   * app-relative media URLs, relative to ITS domain (not the site's).
   */
  mediaUrl(maybeRelative: string): string {
    if (/^https?:\/\//i.test(maybeRelative)) {
      return maybeRelative;
    }
    const separator = maybeRelative.startsWith("/") ? "" : "/";
    return `${this.options.url}${separator}${maybeRelative}`;
  }

  /** A published post by slug + language, or `null` (unknown, CMS down, …). */
  async getPublishedPost(
    slug: string,
    language: BlogLanguage,
  ): Promise<CovalPressPost | null> {
    return this.read(
      `/posts/${encodeURIComponent(slug)}`,
      { language },
      postSchema,
    );
  }

  /** One page of published posts (newest first), or `null` on failure. */
  async listPublished(
    language: BlogLanguage,
    page: number,
    limit: number,
  ): Promise<CovalPressPostPage | null> {
    return this.read(
      "/posts",
      { language, page: String(page), limit: String(limit) },
      postPageSchema,
    );
  }

  /**
   * Every published post of a language (walks the pages, bounded by
   * COVALPRESS.SITEMAP_MAX_PAGES). Returns what was read before any failure.
   */
  async listAllPublished(
    language: BlogLanguage,
  ): Promise<CovalPressPostSummary[]> {
    const posts: CovalPressPostSummary[] = [];
    for (let page = 1; page <= COVALPRESS.SITEMAP_MAX_PAGES; page += 1) {
      const result = await this.listPublished(
        language,
        page,
        COVALPRESS.MAX_PAGE_SIZE,
      );
      if (!result) {
        break;
      }
      posts.push(...result.data);
      if (page >= result.pagination.totalPages) {
        break;
      }
    }
    return posts;
  }

  private async read<T>(
    path: string,
    query: Record<string, string>,
    schema: z.ZodType<T>,
  ): Promise<T | null> {
    const url = `${this.options.url}${COVALPRESS.API_PREFIX}${path}?${new URLSearchParams(query).toString()}`;
    try {
      const response = await this.fetchImpl(url, {
        headers: {
          accept: "application/json",
          [COVALPRESS.API_KEY_HEADER]: this.options.publicKey,
          origin: this.options.origin,
        },
        signal: AbortSignal.timeout(COVALPRESS.FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        // 404 is the normal "unknown slug" answer; anything else is worth a log.
        if (response.status !== 404) {
          logger.warn("CovalPress read failed", {
            path,
            status: response.status,
          });
        }
        return null;
      }
      const parsed = schema.safeParse(await response.json());
      if (!parsed.success) {
        logger.warn("CovalPress returned an unexpected payload", {
          path,
          issues: parsed.error.issues,
        });
        return null;
      }
      return parsed.data;
    } catch (error) {
      logger.warn("CovalPress unreachable", { path, error });
      return null;
    }
  }
}

let cachedService: CovalPressService | null = null;

/**
 * The shared CovalPress client, or `null` when the blog is disabled
 * (FEATURE_BLOG=false). Stateless, so there is nothing to close on shutdown.
 */
export const getCovalPressService = (): CovalPressService | null => {
  if (!config.blog.enabled) {
    return null;
  }
  cachedService ??= new CovalPressService({
    url: config.blog.covalPress.url,
    publicKey: config.blog.covalPress.publicKey,
    origin: trimTrailingSlashes(config.app.baseUrl),
  });
  return cachedService;
};
