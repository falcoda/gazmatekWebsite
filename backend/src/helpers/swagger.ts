import { config } from "@src/helpers/config";
import { docsRateLimiter } from "@src/middleware/security/rateLimit";
import { buildDocument } from "@src/openapi/document";
import type { Express } from "express";
import swaggerUi from "swagger-ui-express";

/**
 * Builds the OpenAPI spec from the schema-first document (`src/openapi/`): the
 * spec is derived entirely from the Zod schemas + typed path declarations, so it
 * cannot drift from the runtime contract. Also written to disk by
 * `scripts/generate-openapi.ts` for the frontend type generator.
 */
export const buildSwaggerSpec = () => buildDocument();

export const setupSwagger = (app: Express) => {
  if (!config.docs.enabled) {
    return;
  }

  const swaggerSpec = buildSwaggerSpec();
  const serveSwagger = swaggerUi.serve;

  app.get(config.docs.jsonPath, docsRateLimiter, (_req, res) => {
    res.json(swaggerSpec);
  });

  app.use(
    config.docs.path,
    docsRateLimiter,
    ...serveSwagger,
    swaggerUi.setup(swaggerSpec, {
      explorer: true,
    }),
  );
};
