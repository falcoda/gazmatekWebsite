import type { ZodOpenApiPathsObject } from "zod-openapi";

const TAGS = ["Health"];

/** Schema-first OpenAPI paths for the health probes (no response schemas). */
export const healthPaths: ZodOpenApiPathsObject = {
  "/api/health/live": {
    get: {
      tags: TAGS,
      summary: "Liveness probe — must stay simple and stable",
      responses: { "200": { description: "Service is alive" } },
    },
  },
  "/api/health/ready": {
    get: {
      tags: TAGS,
      summary: "Readiness probe",
      responses: {
        "200": { description: "Ready — all critical dependencies are up" },
        "503": { description: "A critical dependency is unavailable" },
      },
    },
  },
  "/api/health/details": {
    get: {
      tags: TAGS,
      summary: "Detailed status: feature flags, strategies, mailer state",
      responses: { "200": { description: "Detailed health payload" } },
    },
  },
};
