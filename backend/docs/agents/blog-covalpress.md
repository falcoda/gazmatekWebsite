# Blog (CovalPress)

When to read this: before you touch `src/services/blog/covalPressService.ts`,
the `FEATURE_BLOG` / `COVALPRESS_*` settings, the blog article SSR
(`src/apps/blogSeo.ts`) or the CSP entries added for the CMS. How articles are
exposed to crawlers is in [seo-and-geo.md](seo-and-geo.md).

## Blog (CovalPress)

The blog is **not** stored in this backend: content is authored in the external
**CovalPress** CMS and read through its public API. There is no posts table,
admin back-office or editor in the template.

- gated by `FEATURE_BLOG` (off by default); when on, `COVALPRESS_URL` and
  `COVALPRESS_PUBLIC_KEY` are required (validated at startup)
- `src/services/blog/covalPressService.ts` is the only reader: typed, Zod-validated
  responses, a fetch timeout, and reads that never throw (`null` / `[]` on any
  failure, so crawler routes fall back to the SPA shell / page-only documents).
  `getCovalPressService()` returns `null` when the blog is disabled
- the public key (`cp_pub_*`) is origin-locked: requests send
  `Origin: APP_BASE_URL`, which must be an allowed domain of the key. Never use a
  secret `cp_sec_*` key in this backend
- consumers: `apps/blogSeo.ts` (article SSR, remote HTML re-sanitized with
  `sanitizeBlogHtml` from `src/helpers/html.ts`) and `apps/siteSeo.ts`
  (sitemap.xml, llms.txt)
- when enabled, `createApp.ts` adds the CovalPress origin to the CSP `img-src` /
  `connect-src`, because the SPA reads the CMS directly from the browser
- keep `FEATURE_BLOG` in sync with the frontend's `BLOG_ENABLED`
  (`frontend/src/config/site.ts`)
