import { contactBodySchema, contactResponseSchema } from "@src/schemas/contact";
import type { ZodOpenApiPathsObject } from "zod-openapi";

import { jsonBody, validationError } from "./shared";

/** Schema-first OpenAPI paths for the public contact form. */
export const contactPaths: ZodOpenApiPathsObject = {
  "/api/contact": {
    post: {
      tags: ["Contact"],
      summary: "Send a contact form message to the team (public)",
      requestBody: jsonBody(contactBodySchema),
      responses: {
        "200": {
          description:
            "Accepted (also returned when the honeypot field is filled, in which case nothing is sent)",
          content: { "application/json": { schema: contactResponseSchema } },
        },
        "400": validationError("Validation error"),
        "429": validationError("Too many contact requests"),
        "503": validationError("The notification could not be sent"),
      },
    },
  },
};
