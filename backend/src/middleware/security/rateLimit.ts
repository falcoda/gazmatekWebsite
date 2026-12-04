import { config } from "@src/helpers/config";
import type { Request } from "express";
import type { RateLimitRequestHandler } from "express-rate-limit";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

const CONTACT_RATE_LIMIT_MAX = 5;
const CONTACT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const createLimiter = (
  max: number,
  message: string,
  keyGenerator?: (req: Request) => string,
  windowMs: number = config.rateLimit.windowMs,
): RateLimitRequestHandler =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message },
    ...(keyGenerator && { keyGenerator }),
  });

// Account-scoped key for the login limiter: throttle per submitted email so an
// attacker rotating X-Forwarded-For / source IPs still hits a single bucket per
// targeted account. Falls back to the (now trustworthy) client IP when no email
// is supplied; ipKeyGenerator normalizes IPv6 so a /64 cannot be used to evade.
const loginAccountKeyGenerator = (req: Request): string => {
  const body = req.body as { email?: unknown } | undefined;
  const email =
    body && typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";

  return email
    ? `login:email:${email}`
    : `login:ip:${ipKeyGenerator(req.ip ?? "")}`;
};

export const apiRateLimiter = createLimiter(
  config.rateLimit.maxApi,
  "Too many API requests",
);

export const authRateLimiter = createLimiter(
  config.rateLimit.maxAuth,
  "Too many authentication requests, please try again later",
);

// Per-account limiter layered on top of authRateLimiter for the credential
// brute-force surface (/login): caps attempts per targeted email regardless of
// source IP, so the throttle does not rely solely on a spoofable IP address.
export const loginRateLimiter = createLimiter(
  config.rateLimit.maxAuth,
  "Too many login attempts for this account, please try again later",
  loginAccountKeyGenerator,
);

export const docsRateLimiter = createLimiter(
  config.rateLimit.maxDocs,
  "Too many documentation requests",
);

// Public, unauthenticated form that triggers an outgoing email: much stricter
// than the global limiter, per client IP (5 requests per 10 minutes).
export const contactRateLimiter = createLimiter(
  CONTACT_RATE_LIMIT_MAX,
  "Too many contact requests, please try again later",
  undefined,
  CONTACT_RATE_LIMIT_WINDOW_MS,
);

export const metricsRateLimiter = createLimiter(
  config.rateLimit.maxMetrics,
  "Too many metrics requests",
);
