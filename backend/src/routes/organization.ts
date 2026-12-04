import OrganizationController from "@src/controllers/organization";
import pool from "@src/db/dbConnect";
import { authenticate } from "@src/middleware/auth/authenticate";
import { requireMembership } from "@src/middleware/auth/authorize";
import { Router } from "express";

const organizationRouter = Router();
const organizationController = new OrganizationController(pool);

/**
 * ⭐ TEMPLATE ROUTES — reference multi-tenant (org-scoped) domain.
 *
 * The tenant always comes from the `:orgId` path segment. `requireMembership`
 * verifies the authenticated user belongs to that organization (and, when roles
 * are passed, holds one of them) and attaches `req.membership`. Copy this shape
 * for any org-scoped resource; add `requireMembership(pool, ORG_ROLE.OWNER, ...)`
 * to gate writes by role.
 *
 * OpenAPI is declared schema-first in `src/openapi/organization.ts`.
 */
organizationRouter.get(
  "/:orgId",
  authenticate(pool),
  requireMembership(pool),
  organizationController.getById,
);

export default organizationRouter;
