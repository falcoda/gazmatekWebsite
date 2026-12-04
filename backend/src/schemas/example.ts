import { z } from "zod";

/**
 * ⭐ TEMPLATE SCHEMAS
 *
 * This file contains Zod schemas for example domain validation.
 *
 * TO CUSTOMIZE:
 * 1. Replace 'example' with your domain name (e.g., 'product', 'user', 'post')
 * 2. Update field names and types to match your entity
 * 3. Add business logic validation (min/max lengths, patterns, etc.)
 * 4. Keep one schema per operation (create, update, delete, query)
 *
 * USAGE:
 * - createExampleBodySchema: Validates POST /example request body
 * - updateExampleBodySchema: Validates PUT /example request body
 * - deleteExampleBodySchema: Validates DELETE /example request body
 * - exampleByIdParamsSchema: Validates GET /example/:id path params
 * - listExamplesQuerySchema: Validates GET /example?page=&limit= query params
 */

/**
 * POST /examples - Create example
 * Validates: { name, description? }
 */
export const createExampleBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(255, "Name must be <= 255 chars")
    .describe("Display name of the example (1–255 chars)"),
  description: z
    .string()
    .trim()
    .min(1)
    .nullable()
    .optional()
    .describe("Optional free-text description"),
});

/** Positive integer id of an example, as sent in a JSON body. */
const exampleIdSchema = z
  .number()
  .int()
  .positive()
  .describe("Id of the example to act on");

/**
 * PUT /example - Update example
 * Validates: { example_id, name?, description? }
 * Partial update: an omitted field keeps its current value, and an explicit
 * `description: null` clears the description.
 */
export const updateExampleBodySchema = z.object({
  example_id: exampleIdSchema,
  name: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .optional()
    .describe("New display name; omit to keep the current one"),
  description: z
    .string()
    .trim()
    .min(1)
    .nullable()
    .optional()
    .describe("New description; null clears it, omit to keep the current one"),
});

/**
 * DELETE /example - Soft-delete example
 * Validates: { example_id }
 */
export const deleteExampleBodySchema = z.object({
  example_id: exampleIdSchema,
});

/**
 * GET /example/:id - Get example by id
 * Validates the path params (the id is coerced from the URL segment)
 */
export const exampleByIdParamsSchema = z.object({
  id: z.coerce
    .number()
    .int()
    .positive()
    .describe("Id of the example (path segment)"),
});

/**
 * GET /example - List examples with pagination
 * Validates: { page?, limit? }
 */
export const listExamplesQuerySchema = z.object({
  page: z.coerce
    .number()
    .int()
    .positive()
    .default(1)
    .describe("Page number to fetch (1-based, default 1)"),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(100)
    .default(20)
    .describe("Items per page (max 100, default 20)"),
});

/**
 * ── RESPONSE SCHEMAS ────────────────────────────────────────────────────────
 *
 * Single source of truth for the example domain's response contracts. The
 * controller derives its `Response<T>` types from these via `z.infer`, and
 * `src/openapi/` derives the OpenAPI document via `zod-openapi`. `created_at` is
 * a `z.date()` here because the service returns a `Date` in memory; it is
 * documented as a `date-time` string because Express serialises it to ISO over
 * the wire.
 */

/** Base example entity (no timestamps). */
export const exampleItemSchema = z.object({
  example_id: z.number().int().describe("Stable numeric id of the example"),
  name: z.string().describe("Display name of the example"),
  description: z.string().nullable().describe("Free-text description, or null"),
});

/** Example entity as returned by create/get/list, including its timestamp. */
export const exampleCreatedItemSchema = exampleItemSchema.extend({
  created_at: z.date().describe("Creation timestamp (ISO 8601)"),
});

/** Pagination envelope metadata. */
export const paginationMetaSchema = z.object({
  page: z.number().int().min(1).describe("Current page number (1-based)"),
  limit: z.number().int().min(1).describe("Items per page"),
  total: z
    .number()
    .int()
    .min(0)
    .describe("Total number of items across all pages"),
  totalPages: z.number().int().min(0).describe("Total number of pages"),
});

/** Paginated list payload. */
export const examplePaginatedListSchema = z.object({
  data: z.array(exampleCreatedItemSchema),
  pagination: paginationMetaSchema,
});

export const createExampleResponseSchema = z.object({
  message: z.string(),
  example: exampleCreatedItemSchema,
});

export const getExampleByIdResponseSchema = exampleCreatedItemSchema;

export const listExampleResponseSchema = examplePaginatedListSchema;

export const updateExampleResponseSchema = z.object({
  message: z.string(),
  example: exampleItemSchema,
});

export const deleteExampleResponseSchema = z.object({
  message: z.string(),
  example: exampleItemSchema.pick({ example_id: true }),
});
