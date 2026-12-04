import { z } from "zod";

/**
 * ⭐ ORGANIZATION SCHEMAS
 *
 * Reference multi-tenant (org-scoped) domain. Single source of truth for the
 * organization contracts: types are inferred from these (controllers/types.ts)
 * and the OpenAPI document is derived from them (src/openapi/).
 */

/** An organization entity. */
export const organizationItemSchema = z.object({
  organization_id: z
    .number()
    .int()
    .describe("Stable numeric id of the organization"),
  name: z.string().describe("Display name of the organization"),
  created_at: z.date().describe("When the organization was created (ISO 8601)"),
});

/** The caller's membership context within the organization (from requireMembership). */
const organizationMembershipSchema = z.object({
  organizationId: z
    .number()
    .int()
    .describe("Id of the organization the caller belongs to"),
  role: z
    .string()
    .describe("The caller's role in the organization (owner | admin | member)"),
});

/** GET /organizations/:orgId — the org plus the caller's membership. */
export const organizationResponseSchema = z.object({
  organization: organizationItemSchema,
  membership: organizationMembershipSchema,
});
