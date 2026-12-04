export const NODE_ENV = {
  DEVELOPMENT: "development",
  PRODUCTION: "production",
  TEST: "test",
} as const;

// Mount prefix for the HTTP API. Everything outside this prefix (and the
// metrics/docs paths) is served by the static frontend build.
export const API_PREFIX = "/api";

// The site root path.
export const ROOT_PATH = "/";

// CORS_ORIGIN default, and the wildcard the config rejects (credentialed CORS
// never accepts `*`, and every API call carries the auth cookies).
export const DEFAULT_CORS_ORIGIN = "http://localhost";
export const CORS_WILDCARD_ORIGIN = "*";

export const AUTH_HEADERS = {
  BEARER_PREFIX: "Bearer ",
  API_KEY_PREFIX: "ApiKey ",
} as const;

// Names of the httpOnly cookies carrying the auth tokens (the browser flow).
// The access token is also accepted via `Authorization: Bearer` for non-browser
// clients; the refresh token is cookie-only.
export const AUTH_COOKIES = {
  ACCESS: "token",
  REFRESH: "refresh_token",
} as const;

// Allowed values of the auth cookies' SameSite attribute (COOKIE_SAMESITE).
export const COOKIE_SAME_SITE = {
  LAX: "lax",
  STRICT: "strict",
  NONE: "none",
} as const;

export const HEALTH_STATUS = {
  ALIVE: "alive",
  READY: "ready",
} as const;

export const STORAGE_ERROR_CODES = {
  NOT_FOUND: "ENOENT",
} as const;

// `name` of the AWS SDK error thrown when an S3 object does not exist.
export const S3_ERROR_NAMES = {
  NO_SUCH_KEY: "NoSuchKey",
} as const;

// RFC 2606 / RFC 6761 reserved second-level domains. Mail addressed to them
// always bounces — they exist only for documentation and examples — so the
// mailer never attempts delivery. Repeated bounces to these would inflate the
// bounce rate and get the sending domain blocklisted.
export const RESERVED_EMAIL_DOMAINS = [
  "example.com",
  "example.net",
  "example.org",
] as const;

// RFC 2606 / RFC 6761 reserved top-level domains. Any address under them is
// undeliverable for the same reason (e.g. user@host.test, user@thing.invalid).
export const RESERVED_EMAIL_TLDS = [
  "test",
  "example",
  "invalid",
  "localhost",
] as const;

export const JWT_EXPIRES = {
  // Single source of truth for the access-token lifetime: both the JWT
  // `expiresIn` (tokenService) and the access cookie's Max-Age (authCookies)
  // derive from it, so the two can never drift.
  ACCESS_MINUTES: 15,
  REFRESH_DAYS: 7,
} as const;

// Minimum HS256 secret length (characters). A short / low-entropy JWT secret is
// offline brute-forceable, enabling token forgery — config rejects anything
// shorter when the jwt strategy is enabled, mirroring DATA_ENCRYPTION_KEY's
// strictness. Generate one with `openssl rand -hex 32`.
export const JWT_KEY_MIN_LENGTH = 32;

// The only algorithm the app signs and verifies access tokens with. Passing an
// explicit allowlist to jwt.sign/jwt.verify means the verifier never trusts the
// token header's `alg` field, closing algorithm-confusion / `alg:none` attacks.
export const JWT_ALGORITHM = "HS256" as const;
export const JWT_ALGORITHMS = [JWT_ALGORITHM] as const;

// Known placeholder JWT secrets shipped in `.env.example`. The config rejects
// these verbatim so a clone that copies the example file without regenerating
// JWT_KEY refuses to boot rather than running with a publicly-known signing key
// (which would let anyone forge tokens). Add any future example value here.
export const JWT_KEY_PLACEHOLDERS = [
  "your-secret-jwt-key-here-32-bytes-min",
  "change_me",
  "changeme",
] as const;

// Actor type carried by an access token's `scope` claim. The template ships a
// single actor (`user`); add an entry per actor (volunteer, admin, …) and wire
// its resolution in the JWT strategy to support multiple authenticatable kinds.
export const AUTH_SCOPE = {
  USER: "user",
} as const;

/** @public Template API (Rule 4 pattern): type an actor's scope downstream. */
export type AuthScope = (typeof AUTH_SCOPE)[keyof typeof AUTH_SCOPE];

// Tokens minted before scopes existed carry no `scope` claim; treat them as the
// user actor so they keep working after the upgrade.
export const DEFAULT_AUTH_SCOPE = AUTH_SCOPE.USER;

// Global platform role (users.role), checked by requireRole().
export const USER_ROLE = {
  ADMIN: "admin",
  MEMBER: "member",
} as const;

/** @public Template API (Rule 4 pattern): type a users.role value downstream. */
export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

// Per-organization membership role (organization_members.role), checked by
// requireMembership() and by service-layer policy helpers.
export const ORG_ROLE = {
  OWNER: "owner",
  ADMIN: "admin",
  MEMBER: "member",
} as const;

/** @public Template API (Rule 4 pattern): type a membership role downstream. */
export type OrgRole = (typeof ORG_ROLE)[keyof typeof ORG_ROLE];

// URL param carrying the tenant (organization) id on org-scoped routes; read by
// requireMembership(). The tenant never comes from a body field or a header.
export const TENANT_PARAM = "orgId";

// Languages the blog is published in (read from CovalPress). Mirrors the
// frontend's SUPPORTED_LANGUAGES; extend both, and enable the language on the
// CovalPress blog, to add one.
export const BLOG_LANGUAGE = {
  EN: "en",
  FR: "fr",
} as const;

export type BlogLanguage = (typeof BLOG_LANGUAGE)[keyof typeof BLOG_LANGUAGE];

export const BLOG_LANGUAGES = Object.values(BLOG_LANGUAGE) as BlogLanguage[];

// The primary blog language. Mirrors the frontend's DEFAULT_LANGUAGE, which is
// served at the URL root with NO language prefix (better SEO for the primary
// language). Keep these two in sync.
export const DEFAULT_BLOG_LANGUAGE: BlogLanguage = BLOG_LANGUAGE.FR;

// URL segment of the public blog. The SEO server route and sitemap build
// article URLs to match the frontend's i18n routing (I18N_ROUTING=true): the
// DEFAULT_BLOG_LANGUAGE is unprefixed (`/<BLOG_PATH_SEGMENT>/<slug>`) while every
// other language is prefixed (`/<language>/<BLOG_PATH_SEGMENT>/<slug>`).
export const BLOG_PATH_SEGMENT = "blog";

// Crawler-facing SEO / GEO endpoints served outside the API prefix
// (see apps/siteSeo.ts).
export const SEO_ROUTE = {
  ROBOTS: "/robots.txt",
  SITEMAP: "/sitemap.xml",
  LLMS: "/llms.txt",
} as const;

// Written by the frontend build (`npm run prerender`, see frontend
// src/config/seo.ts) at the root of the served build. Keep in sync with the
// frontend's SEO_MANIFEST_FILE and MANIFEST_VERSION.
export const SEO_MANIFEST_FILE = "seo-manifest.json";
export const SEO_MANIFEST_VERSION = 1;

// Marks server-rendered <head> tags; the SPA removes them on boot so its own
// SeoHead tags are the only ones. Mirrors the frontend's SSR_HEAD_ATTRIBUTE.
export const SSR_HEAD_ATTRIBUTE = "data-ssr";

// Generated SEO documents (sitemap.xml, llms.txt) rebuild from CovalPress reads;
// cache them briefly so a burst of crawler hits cannot hammer the CMS.
export const SEO_DOCUMENT_CACHE_TTL_MS = 60_000;

// Latest published posts listed per language in llms.txt.
export const LLMS_TXT_POSTS_PER_LANGUAGE = 20;

// API paths crawlers may still fetch although `${API_PREFIX}/` is disallowed.
// Crawlers that RENDER JavaScript (Googlebot, Bingbot) must reach the public
// reads the public pages are built from, or they index an empty page. Google and
// Bing apply the longest matching rule, so these win over `Disallow: /api/`
// (`$` anchors the end of the URL, `?` matches a query-string call). Empty by
// default: the blog is read from CovalPress, a separate origin robots.txt does
// not govern.
export const CRAWLABLE_API_PATHS: readonly string[] = [];

// User agents of crawlers that collect content to TRAIN models (as opposed to
// AI search / answer crawlers such as OAI-SearchBot, ChatGPT-User,
// PerplexityBot, Claude-SearchBot, Claude-User, which fetch pages to cite them).
// Disallowed in robots.txt only when SEO_BLOCK_AI_TRAINING=true.
export const AI_TRAINING_CRAWLERS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "meta-externalagent",
  "Bytespider",
  "cohere-training-data-crawler",
] as const;

// CovalPress CMS public read API (see services/blog/covalPressService.ts).
export const COVALPRESS = {
  API_PREFIX: "/api/public",
  API_KEY_HEADER: "x-api-key",
  // Upper bound on a CovalPress read so a slow/unreachable CMS never stalls a
  // crawler response; on timeout the caller falls back (SPA shell, no posts).
  FETCH_TIMEOUT_MS: 2500,
  // CovalPress caps a public list page at 100 items.
  MAX_PAGE_SIZE: 100,
  // Pages walked per language when listing every post for sitemap.xml
  // (MAX_PAGE_SIZE × this = the per-language ceiling).
  SITEMAP_MAX_PAGES: 50,
} as const;
