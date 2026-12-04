import { config } from "@src/helpers/config";
import { ROOT_PATH } from "@src/helpers/constants";
import { HTTP_STATUS } from "@src/helpers/error/constants";
import {
  DEFAULT_LANGUAGE,
  HTTP_METHOD,
  KNOWN_PAGE_SEGMENTS,
  LEGACY_DETAIL_PREFIX_MAP,
  LEGACY_FLAT_URL_MAP,
  LEGACY_SEGMENT_MAP,
  SUPPORTED_LANGUAGES,
} from "@src/middleware/site/siteConstants";
import type { NextFunction, Request, Response } from "express";

const REDIRECTED_METHODS: ReadonlySet<string> = new Set([
  HTTP_METHOD.GET,
  HTTP_METHOD.HEAD,
]);

/** A trailing `.ext` marks a file request (assets, robots.txt, sitemap.xml). */
const isFileRequest = (urlPath: string): boolean => {
  const lastSegment = urlPath.slice(urlPath.lastIndexOf("/") + 1);
  return lastSegment.lastIndexOf(".") > 0;
};

/**
 * The single host search engines should see, read from APP_BASE_URL. Every
 * other sub-host (www, mainly) is 301'd here: both used to answer 200, which
 * made the whole site look duplicated to Google.
 */
const canonicalHost = (): string =>
  new URL(config.app.baseUrl).hostname.toLowerCase();

/**
 * Request host without the port, reading X-Forwarded-Host first since the app
 * runs behind a reverse proxy. Read here rather than through `trust proxy` so
 * it does not also change req.ip / req.protocol app-wide.
 */
const requestHost = (req: Request): string => {
  const forwarded = req.headers["x-forwarded-host"];
  const raw =
    (typeof forwarded === "string" ? forwarded.split(",", 1)[0] : undefined) ??
    req.headers.host ??
    "";

  return raw.trim().split(":", 1)[0].toLowerCase();
};

/**
 * True for sub-hosts of the canonical host only (www.gazmatek.com and
 * friends), so localhost and container hostnames are never redirected.
 */
const needsHostRedirect = (host: string, canonical: string): boolean =>
  host !== canonical && host.endsWith(`.${canonical}`);

/** Picks the first supported language from an Accept-Language header. */
const preferredLanguage = (header: string | undefined): string => {
  if (!header) return DEFAULT_LANGUAGE;

  const codes = header
    .split(",")
    .map((part) => part.split(";", 1)[0].trim().split("-", 1)[0].toLowerCase());

  return (
    codes.find((code) => SUPPORTED_LANGUAGES.includes(code)) ?? DEFAULT_LANGUAGE
  );
};

/** Rewrites legacy aliases (/artistes, /artiste/x) in place. */
const rewriteLegacySegments = (segments: string[]): void => {
  if (segments.length === 0) return;

  const first = segments[0];
  const flatAlias = LEGACY_SEGMENT_MAP[first];
  const detailAlias = LEGACY_DETAIL_PREFIX_MAP[first];

  if (flatAlias && segments.length === 1) {
    segments.splice(0, 1, ...flatAlias.split("/"));
  } else if (detailAlias && segments.length === 2) {
    segments[0] = detailAlias;
  }
};

/**
 * Computes the canonical URL path for a page request:
 *   - legacy aliases are rewritten (/artiste/x → /artists/x, /artistes → /artists)
 *   - a missing language prefix is added for known pages (/artists → /fr/artists)
 *   - trailing slashes are stripped (/fr/artists/ → /fr/artists), except on
 *     the localized home which keeps its trailing slash (/fr/)
 *
 * Returns null when the path is already canonical or not owned by the SPA.
 */
export const canonicalPath = (urlPath: string): string | null => {
  const segments = urlPath.split("/").filter(Boolean);
  if (segments.length === 0) return null; // root is handled separately

  let lang: string | null = null;
  if (SUPPORTED_LANGUAGES.includes(segments[0])) {
    lang = segments.shift() ?? null;
  }

  // Flat root URLs from the previous site (/nx, /moracid, …). Without this
  // they fall through to the SPA, which answers 200 and then client-side
  // redirects to the home page: Google reads that as a soft 404.
  const flatTarget =
    segments.length === 1 ? LEGACY_FLAT_URL_MAP[segments[0]] : undefined;
  if (flatTarget) {
    return `/${lang ?? DEFAULT_LANGUAGE}/${flatTarget}`;
  }

  if (
    !lang &&
    (segments.length === 0 || !KNOWN_PAGE_SEGMENTS.has(segments[0]))
  ) {
    return null;
  }

  rewriteLegacySegments(segments);

  const resolvedLang = lang ?? DEFAULT_LANGUAGE;
  const canonical =
    segments.length === 0
      ? `/${resolvedLang}/`
      : `/${resolvedLang}/${segments.join("/")}`;

  return canonical === urlPath ? null : canonical;
};

/**
 * Server-side redirects so search engines get real HTTP redirects instead
 * of the SPA's client-side <Navigate> ones:
 *   - 301 off the www host onto the canonical one, folded into the path
 *     redirect below so a request never needs two hops
 *   - 302 on the root, based on Accept-Language (varies per visitor)
 *   - 301 on legacy aliases, legacy flat URLs, missing language prefixes
 *     and trailing slashes
 */
export const redirectMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (!REDIRECTED_METHODS.has(req.method)) {
    next();
    return;
  }

  // Never redirect file requests (assets, robots.txt, sitemap.xml, …)
  if (isFileRequest(req.path)) {
    next();
    return;
  }

  const queryIndex = req.originalUrl.indexOf("?");
  const query = queryIndex === -1 ? "" : req.originalUrl.slice(queryIndex);

  // Off-host requests are sent to the canonical host in the same hop as the
  // path fix, so www.gazmatek.com/evenements lands on gazmatek.com/fr/events
  // without chaining two redirects.
  const host = canonicalHost();
  const offHost = needsHostRedirect(requestHost(req), host);
  const absolute = (target: string): string =>
    offHost ? `https://${host}${target}` : target;

  if (req.path === ROOT_PATH) {
    const lang = preferredLanguage(req.headers["accept-language"]);
    res.vary("Accept-Language");
    res.redirect(HTTP_STATUS.FOUND, absolute(`/${lang}/${query}`));
    return;
  }

  const canonical = canonicalPath(req.path);
  if (canonical) {
    res.redirect(
      HTTP_STATUS.MOVED_PERMANENTLY,
      absolute(`${canonical}${query}`),
    );
    return;
  }

  if (offHost) {
    res.redirect(
      HTTP_STATUS.MOVED_PERMANENTLY,
      absolute(`${req.path}${query}`),
    );
    return;
  }

  next();
};
