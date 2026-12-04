import {
  createExampleBodySchema,
  createExampleResponseSchema,
  deleteExampleBodySchema,
  deleteExampleResponseSchema,
  exampleByIdParamsSchema,
  exampleItemSchema,
  listExampleResponseSchema,
  listExamplesQuerySchema,
  updateExampleBodySchema,
  updateExampleResponseSchema,
} from "@src/schemas/example";
import type {
  ZodOpenApiPathsObject,
  ZodOpenApiResponseObject,
} from "zod-openapi";

import { jsonBody, security, validationError } from "./shared";

const TAGS = ["Example"];
const SECURITY = security("bearerAuth", "apiKeyAuth");
const validation400: ZodOpenApiResponseObject =
  validationError("Validation error");
const unauthorized: ZodOpenApiResponseObject = validationError("Unauthorized");

/** Schema-first OpenAPI paths for the example domain (replaces the @swagger JSDoc). */
export const examplePaths: ZodOpenApiPathsObject = {
  "/api/example": {
    post: {
      tags: TAGS,
      summary: "Create a new example",
      security: SECURITY,
      requestBody: jsonBody(createExampleBodySchema),
      responses: {
        "201": {
          description: "Example created successfully",
          content: {
            "application/json": { schema: createExampleResponseSchema },
          },
        },
        "400": validation400,
        "401": unauthorized,
      },
    },
    get: {
      tags: TAGS,
      summary: "List examples with pagination",
      security: SECURITY,
      requestParams: { query: listExamplesQuerySchema },
      responses: {
        "200": {
          description: "Paginated list of examples",
          content: {
            "application/json": { schema: listExampleResponseSchema },
          },
        },
        "401": unauthorized,
      },
    },
    put: {
      tags: TAGS,
      summary: "Update an existing example",
      security: SECURITY,
      requestBody: jsonBody(updateExampleBodySchema),
      responses: {
        "200": {
          description: "Example updated successfully",
          content: {
            "application/json": { schema: updateExampleResponseSchema },
          },
        },
        "400": validation400,
        "401": unauthorized,
        "404": validationError("Example not found or soft-deleted"),
      },
    },
    delete: {
      tags: TAGS,
      summary: "Soft-delete an example",
      security: SECURITY,
      requestBody: jsonBody(deleteExampleBodySchema),
      responses: {
        "200": {
          description: "Example deleted successfully",
          content: {
            "application/json": { schema: deleteExampleResponseSchema },
          },
        },
        "400": validation400,
        "401": unauthorized,
        "404": validationError("Example not found or already deleted"),
      },
    },
  },
  "/api/example/{id}": {
    get: {
      tags: TAGS,
      summary: "Get a single example by id",
      security: SECURITY,
      requestParams: { path: exampleByIdParamsSchema },
      responses: {
        "200": {
          description: "Example found",
          content: { "application/json": { schema: exampleItemSchema } },
        },
        "400": validation400,
        "401": unauthorized,
        "404": validationError("Example not found or soft-deleted"),
      },
    },
  },
};
