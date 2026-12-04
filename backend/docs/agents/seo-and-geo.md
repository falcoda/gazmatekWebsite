# SEO And GEO

When to read this: before you touch a crawler-facing route or document
(`src/apps/siteSeo.ts`, `src/apps/seoManifest.ts`, `src/apps/blogSeo.ts`,
`src/helpers/seo.ts`, `src/helpers/html.ts`), `robots.txt` / `sitemap.xml` /
`llms.txt`, the SEO constants in `src/helpers/constants.ts`, or the middleware
order in `createApp.ts` ahead of `express.static`. The blog source itself is in
[blog-covalpress.md](blog-covalpress.md).

## SEO And GEO

The frontend is a SPA, and most crawlers, **AI/answer-engine crawlers
especially** (GPTBot, ClaudeBot, PerplexityBot, …), never execute JavaScript.
Every crawler-facing URL is therefore answered with real HTML, served **before**
`express.static` and the SPA catch-all (order matters in `createApp.ts`):

| URL | Served by | Content |
| --- | --- | --- |
| `/<lang>/blog/<slug>` | `apps/blogSeo.ts` | article rendered per request from CovalPress (head, JSON-LD `BlogPosting`, body); only when `FEATURE_BLOG` |
| indexable pages (`/`, `/en/`, `/blog`, …) | `apps/siteSeo.ts` | build-time pre-rendered HTML (`build/prerendered/…`) |
| `/sitemap.xml` | `apps/siteSeo.ts` | indexable pages (hreflang alternates + `x-default`) + published articles (when `FEATURE_BLOG`) |
| `/robots.txt` | `apps/siteSeo.ts` | disallows `/api/` (except the public reads JS-rendering crawlers need, `CRAWLABLE_API_PATHS`, empty by default) and private pages; optional AI-training block |
| `/llms.txt` | `apps/siteSeo.ts` | [llmstxt.org](https://llmstxt.org) Markdown map: summary, pages and latest articles per language |

The page list comes from **`build/seo-manifest.json`**, written by the frontend
build (`npm run prerender`, driven by `frontend/src/config/seo.ts`). It is the
same generated-artifact flow as `openapi.json`, in the other direction: the
frontend page registry → manifest → backend crawler documents. The manifest is
validated with Zod (`apps/seoManifest.ts`) and re-read when its mtime changes, so
a frontend-only deploy is picked up without restarting the API; the blog
article renderer re-reads `build/index.html` the same way (a stale copy would
point at hashed assets the new build deleted). Without a
manifest (local dev) the page middleware falls through and the documents contain
only the blog (if enabled).

Rules:

- never hand-list public pages in the backend: add them to `INDEXABLE_PAGES` /
  `CRAWL_DISALLOWED_PAGES` in `frontend/src/config/seo.ts`
- keep `SEO_MANIFEST_FILE` / `SEO_MANIFEST_VERSION` (`src/helpers/constants.ts`)
  in sync with the frontend's `SEO_MANIFEST_FILE` (`frontend/src/config/seo.ts`) /
  `MANIFEST_VERSION` (`frontend/scripts/prerender.ts`) — bump both on a shape change
- robots.txt allows every crawler by default; set `SEO_BLOCK_AI_TRAINING=true`
  to disallow model-training bots (`AI_TRAINING_CRAWLERS`) while keeping AI
  search/answer bots allowed
- crawler routes live outside `/api`, so attach `apiRateLimiter` explicitly to
  any that touch Postgres or an upstream service (CovalPress)
- a new public API read that a public page renders from must be added to
  `CRAWLABLE_API_PATHS`, or JS-rendering crawlers index the page empty
- server-rendered head tags carry `data-ssr` (`SSR_HEAD_ATTRIBUTE`) so the SPA
  drops them on boot; build HTML with replacement **functions**
  (`.replace(re, () => html)`), never a string that may contain `$&` / `$'`
- `/<default-language>/…` is 301-redirected to the unprefixed URL server-side
