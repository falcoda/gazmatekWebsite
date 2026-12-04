import { config } from "@src/helpers/config";
import { API_PREFIX, AUTH_COOKIES, JWT_EXPIRES } from "@src/helpers/constants";
import type { CookieOptions, Request, Response } from "express";

// Both derive from JWT_EXPIRES so the cookie lifetimes can never drift from the
// token lifetimes. The access cookie lives as long as the access token; once it
// is gone the refresh cookie drives a silent refresh.
const ACCESS_COOKIE_MAX_AGE_MS = JWT_EXPIRES.ACCESS_MINUTES * 60 * 1000;
const REFRESH_COOKIE_MAX_AGE_MS =
  JWT_EXPIRES.REFRESH_DAYS * 24 * 60 * 60 * 1000;

// The refresh cookie is scoped to the auth routes, so it is sent only to
// /refresh and /logout — never on regular API requests.
const REFRESH_COOKIE_PATH = `${API_PREFIX}/auth`;

function baseCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: config.auth.cookie.secure,
    sameSite: config.auth.cookie.sameSite,
    domain: config.auth.cookie.domain,
  };
}

/**
 * Sets the httpOnly access + refresh token cookies. The access + refresh token
 * system is unchanged — these cookies are simply how the browser transports the
 * tokens instead of a JSON body / localStorage.
 */
export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
): void {
  res.cookie(AUTH_COOKIES.ACCESS, tokens.accessToken, {
    ...baseCookieOptions(),
    path: "/",
    maxAge: ACCESS_COOKIE_MAX_AGE_MS,
  });

  res.cookie(AUTH_COOKIES.REFRESH, tokens.refreshToken, {
    ...baseCookieOptions(),
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  });
}

/**
 * A request cookie as a string, or undefined. Express types `req.cookies` as
 * `Record<string, any>`, and it is absent until cookie-parser has run.
 */
export function readCookie(req: Request, name: string): string | undefined {
  const cookies = req.cookies as Partial<Record<string, unknown>> | undefined;
  const value = cookies?.[name];
  return typeof value === "string" ? value : undefined;
}

/** Clears both auth cookies (logout). Attributes must mirror those used to set them. */
export function clearAuthCookies(res: Response): void {
  res.clearCookie(AUTH_COOKIES.ACCESS, { ...baseCookieOptions(), path: "/" });
  res.clearCookie(AUTH_COOKIES.REFRESH, {
    ...baseCookieOptions(),
    path: REFRESH_COOKIE_PATH,
  });
}
