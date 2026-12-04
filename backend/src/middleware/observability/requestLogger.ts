import { config } from "@src/helpers/config";
import { API_PREFIX } from "@src/helpers/constants";
import { logger } from "@src/helpers/logger";
import type { RequestHandler } from "express";

// The backend only owns the API, metrics and docs namespaces. Every other path
// falls through to the static frontend build (assets + SPA fallback), and those
// requests are pure noise in the logs — so we record backend traffic only.
const isBackendRequest = (originalUrl: string): boolean => {
  const [pathname] = originalUrl.split("?", 1);

  const isApi =
    pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`);

  const isMetrics = config.metrics.enabled && pathname === config.metrics.path;

  const isDocs =
    config.docs.enabled &&
    (pathname === config.docs.path ||
      pathname.startsWith(`${config.docs.path}/`) ||
      pathname === config.docs.jsonPath);

  return isApi || isMetrics || isDocs;
};

export const requestLoggerMiddleware: RequestHandler = (req, res, next) => {
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    if (!isBackendRequest(req.originalUrl)) {
      return;
    }

    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;

    // Log only the pathname, never the query string: a secret accidentally
    // placed in a query param would otherwise be written verbatim (the logger's
    // redaction is key-based and cannot scrub values embedded in a URL).
    const [pathname] = req.originalUrl.split("?", 1);

    logger.info("HTTP request completed", {
      request_id: req.requestId,
      method: req.method,
      path: pathname,
      status_code: res.statusCode,
      duration_ms: Math.round(durationMs * 100) / 100,
    });
  });

  next();
};
