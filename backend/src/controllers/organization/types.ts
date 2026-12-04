import type {
  organizationItemSchema,
  organizationResponseSchema,
} from "@src/schemas/organization";
import type { z } from "zod";

/**
 * Organization contracts, inferred from the Zod schemas in
 * `schemas/organization.ts` — the single source of truth. Never hand-write.
 */
export type OrganizationItem = z.infer<typeof organizationItemSchema>;
export type OrganizationResponse = z.infer<typeof organizationResponseSchema>;
