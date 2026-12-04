import { getOrganizationMembership } from "@src/db/query/authorization/getOrganizationMembership.types";
import { getUserGlobalRole } from "@src/db/query/authorization/getUserGlobalRole.types";
import { TENANT_PARAM } from "@src/helpers/constants";
import { ERROR_MESSAGES } from "@src/helpers/error/constants";
import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from "@src/helpers/error/errors";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { Pool } from "pg";

const INVALID_TENANT_ID_MESSAGE = `${TENANT_PARAM} must be a positive integer`;

const getAuthenticatedUserId = (req: Request): number | string | undefined =>
  req.user?.id ?? req.user_id;

/**
 * Route guard for coarse-grained, platform-level authorization: allows the
 * request only when the authenticated user's GLOBAL role (`users.role`) is one
 * of `roles`. Place it after `authenticate(pool)`.
 *
 * @example
 * router.delete("/users/:id", authenticate(pool), requireRole(pool, USER_ROLE.ADMIN), ...);
 */
export const requireRole = (pool: Pool, ...roles: string[]): RequestHandler => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const userId = getAuthenticatedUserId(req);
      if (userId === undefined) {
        throw new UnauthorizedError();
      }

      const rows = await getUserGlobalRole.run({ userId }, pool);
      const role = rows[0]?.role;

      if (!role || !roles.includes(role)) {
        throw new ForbiddenError();
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Route guard for multi-tenant access: resolves the tenant from the `:orgId`
 * URL param, loads the authenticated user's membership role in that org, and —
 * when `roles` is non-empty — requires it to be one of them. On success it
 * attaches `req.membership` for downstream service-layer policy checks.
 *
 * Place it after `authenticate(pool)` on routes nested under `/:orgId`. Passing
 * no roles means "any member of the org".
 *
 * @example
 * router.get("/organizations/:orgId/events", authenticate(pool), requireMembership(pool), ...);
 * router.post("/organizations/:orgId/events", authenticate(pool), requireMembership(pool, ORG_ROLE.OWNER, ORG_ROLE.ADMIN), ...);
 */
export const requireMembership = (
  pool: Pool,
  ...roles: string[]
): RequestHandler => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const userId = getAuthenticatedUserId(req);
      if (userId === undefined) {
        throw new UnauthorizedError();
      }

      const organizationId = Number(req.params[TENANT_PARAM]);
      if (!Number.isSafeInteger(organizationId) || organizationId <= 0) {
        // Same shape as validateRequest errors, so clients handle both alike.
        throw new ValidationError(ERROR_MESSAGES.REQUEST_VALIDATION_FAILED, [
          { path: TENANT_PARAM, message: INVALID_TENANT_ID_MESSAGE },
        ]);
      }

      const rows = await getOrganizationMembership.run(
        { organizationId, userId },
        pool,
      );
      const role = rows[0]?.role;

      // No row → the user is not a member of this organization.
      if (!role) {
        throw new ForbiddenError();
      }

      if (roles.length > 0 && !roles.includes(role)) {
        throw new ForbiddenError();
      }

      req.membership = { organizationId, role };
      next();
    } catch (error) {
      next(error);
    }
  };
};
