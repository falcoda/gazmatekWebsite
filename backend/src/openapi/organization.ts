import { organizationResponseSchema } from "@src/schemas/organization";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";

import { security, validationError } from "./shared";

const TAGS = ["Organization"];

/** Schema-first OpenAPI paths for the organization domain. */
export const organizationPaths: ZodOpenApiPathsObject = {
  "/api/organizations/{orgId}": {
    get: {
      tags: TAGS,
      summary: "Get an organization the caller belongs to",
      security: security("bearerAuth", "apiKeyAuth"),
      requestParams: {
        path: z.object({
          orgId: z.coerce
            .number()
            .int()
            .describe("Organization id (the tenant)"),
        }),
      },
      responses: {
        "200": {
          description: "The organization and the caller's membership",
          content: {
            "application/json": { schema: organizationResponseSchema },
          },
        },
        "401": validationError("Unauthorized"),
        "403": validationError("Not a member of this organization"),
        "404": validationError("Organization not found"),
      },
    },
  },
};
