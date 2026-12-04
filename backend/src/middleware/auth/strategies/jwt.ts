import { getUserByEmail } from "@src/db/query/auth/getUserByEmail.types";
import { readCookie } from "@src/helpers/authCookies";
import { AUTH_COOKIES, AUTH_HEADERS, AUTH_SCOPE } from "@src/helpers/constants";
import { ERROR_MESSAGES } from "@src/helpers/error/constants";
import { UnauthorizedError } from "@src/helpers/error/errors";
import {
  getCachedAuthUser,
  setCachedAuthUser,
} from "@src/middleware/auth/authUserCache";
import { verifyAccessToken } from "@src/services/auth/tokenService";
import { AUTH_STRATEGY } from "@src/types/config";
import type { AuthenticatedUser } from "@src/types/requestTypes";
import type { Request } from "express";
import type { Pool } from "pg";

// Reads the access token from the httpOnly cookie (the browser flow) or from an
// `Authorization: Bearer` header (non-browser clients / tests).
const extractAccessToken = (req: Request): string | null => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith(AUTH_HEADERS.BEARER_PREFIX)) {
    return authHeader.slice(AUTH_HEADERS.BEARER_PREFIX.length);
  }

  return readCookie(req, AUTH_COOKIES.ACCESS) ?? null;
};

export const authenticateWithJwt = async (
  req: Request,
  client: Pool,
): Promise<AuthenticatedUser | null> => {
  const token = extractAccessToken(req);

  if (!token) {
    return null;
  }

  // Signature/expiry are verified here on every request (the cache below only
  // memoises the user lookup, never the token's validity).
  const claims = verifyAccessToken(token);

  // The template wires a single actor (`user`). To support another actor, branch
  // on `claims.scope` here and resolve its identity from the right table.
  if (claims.scope !== AUTH_SCOPE.USER) {
    throw new UnauthorizedError(ERROR_MESSAGES.UNAUTHORIZED);
  }

  const userEmail = claims.subject;
  const cachedUser = getCachedAuthUser(userEmail);

  if (cachedUser) {
    return cachedUser;
  }

  const rows = await getUserByEmail.run({ email: userEmail }, client);

  if (rows.length === 0) {
    throw new UnauthorizedError(ERROR_MESSAGES.UNAUTHORIZED);
  }

  const user = rows[0];

  const authenticatedUser: AuthenticatedUser = {
    id: user.user_id,
    email: user.email,
    authType: AUTH_STRATEGY.JWT,
  };

  setCachedAuthUser(userEmail, authenticatedUser);

  return authenticatedUser;
};
