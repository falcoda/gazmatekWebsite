import { config } from "@src/helpers/config";
import { AUTH_COOKIES } from "@src/helpers/constants";
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  loginResponseSchema,
  logoutResponseSchema,
  meResponseSchema,
  registerBodySchema,
  registerResponseSchema,
  resetPasswordBodySchema,
} from "@src/schemas/auth";
import { contactBodySchema, contactResponseSchema } from "@src/schemas/contact";
import {
  createExampleBodySchema,
  createExampleResponseSchema,
  deleteExampleBodySchema,
  deleteExampleResponseSchema,
  exampleItemSchema,
  listExampleResponseSchema,
  paginationMetaSchema,
  updateExampleBodySchema,
  updateExampleResponseSchema,
} from "@src/schemas/example";
import {
  organizationItemSchema,
  organizationResponseSchema,
} from "@src/schemas/organization";
import {
  messageResponseSchema,
  validationErrorResponseSchema,
} from "@src/schemas/shared";
import { z } from "zod";
import type { ZodOpenApiObject } from "zod-openapi";
import { createDocument } from "zod-openapi";

import { authPaths } from "./auth";
import { contactPaths } from "./contact";
import { examplePaths } from "./example";
import { healthPaths } from "./health";
import { organizationPaths } from "./organization";

/**
 * The named OpenAPI components: the SAME Zod object each route validates against,
 * so the spec can never drift from the runtime contract. Registering them in
 * Zod's global registry (which zod-openapi reads) names each one exactly once,
 * by its real usage — `$ref`'d from the paths. Keep the names stable: the
 * frontend type generator routes per-resource by these component names.
 * Query and path schemas are expanded into OpenAPI parameters, never emitted as
 * components, so they are not registered here (tests/unit/structure/
 * openapiContracts.test.ts checks every entry reaches the document).
 */
export const COMPONENTS: Record<string, z.ZodType> = {
  // ── Auth ──────────────────────────────────────────────────────────────────
  RegisterBody: registerBodySchema,
  LoginBody: loginBodySchema,
  ForgotPasswordBody: forgotPasswordBodySchema,
  ResetPasswordBody: resetPasswordBodySchema,
  RegisterResponse: registerResponseSchema,
  LoginResponse: loginResponseSchema,
  MeResponse: meResponseSchema,
  LogoutResponse: logoutResponseSchema,
  // ── Shared ────────────────────────────────────────────────────────────────
  MessageResponse: messageResponseSchema,
  ValidationErrorResponse: validationErrorResponseSchema,
  // ── Example ───────────────────────────────────────────────────────────────
  ExampleItem: exampleItemSchema,
  PaginationMeta: paginationMetaSchema,
  CreateExampleBody: createExampleBodySchema,
  CreateExampleResponse: createExampleResponseSchema,
  ListExampleResponse: listExampleResponseSchema,
  UpdateExampleBody: updateExampleBodySchema,
  UpdateExampleResponse: updateExampleResponseSchema,
  DeleteExampleBody: deleteExampleBodySchema,
  DeleteExampleResponse: deleteExampleResponseSchema,
  // ── Contact ───────────────────────────────────────────────────────────────
  ContactBody: contactBodySchema,
  ContactResponse: contactResponseSchema,
  // ── Organization ──────────────────────────────────────────────────────────
  OrganizationItem: organizationItemSchema,
  OrganizationResponse: organizationResponseSchema,
};

for (const [id, schema] of Object.entries(COMPONENTS)) {
  z.globalRegistry.add(schema, { id });
}

/**
 * Schema-first OpenAPI document. Every component below is the SAME Zod object the
 * routes validate against (`validateRequest(...)`), so the spec can never drift
 * from the runtime contract. Component names are the registration keys — keep
 * them stable, the frontend type generator routes by these names.
 *
 * `reused: "inline"` keeps the document close to the previous shape: only the
 * registered components are `$ref`'d; nested sub-schemas stay inline.
 */
const document: ZodOpenApiObject = {
  openapi: "3.1.0",
  info: {
    title: config.docs.title,
    version: config.app.version,
    description: "Schema-first OpenAPI document for the backend template",
  },
  servers: [{ url: config.app.baseUrl }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      apiKeyAuth: {
        type: "apiKey",
        in: "header",
        name: config.auth.apiKeyHeader,
      },
      // The browser flow: the access token rides in the httpOnly access cookie.
      cookieAuth: { type: "apiKey", in: "cookie", name: AUTH_COOKIES.ACCESS },
    },
  },
  paths: {
    ...authPaths,
    ...contactPaths,
    ...examplePaths,
    ...organizationPaths,
    ...healthPaths,
  },
};

/** Builds the OpenAPI 3.1 document from the Zod schemas + typed path declarations. */
export const buildDocument = () =>
  createDocument(document, { reused: "inline" });
