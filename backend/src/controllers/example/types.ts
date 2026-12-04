import type {
  createExampleBodySchema,
  createExampleResponseSchema,
  deleteExampleBodySchema,
  deleteExampleResponseSchema,
  exampleByIdParamsSchema,
  exampleCreatedItemSchema,
  exampleItemSchema,
  examplePaginatedListSchema,
  getExampleByIdResponseSchema,
  listExampleResponseSchema,
  listExamplesQuerySchema,
  paginationMetaSchema,
  updateExampleBodySchema,
  updateExampleResponseSchema,
} from "@src/schemas/example";
import type { z } from "zod";

/**
 * Request and response contracts for the example domain.
 *
 * Every type here is inferred from a Zod schema in `schemas/example.ts` — the
 * single source of truth shared with runtime validation (`validateRequest`) and
 * the OpenAPI spec (`src/openapi/`). Never hand-write these shapes.
 */

// ── Request contracts ───────────────────────────────────────────────────────
export type CreateExampleBody = z.infer<typeof createExampleBodySchema>;
export type UpdateExampleBody = z.infer<typeof updateExampleBodySchema>;
export type DeleteExampleBody = z.infer<typeof deleteExampleBodySchema>;
export type ExampleByIdParams = z.infer<typeof exampleByIdParamsSchema>;
export type ListExamplesQuery = z.infer<typeof listExamplesQuerySchema>;

// ── Response contracts ──────────────────────────────────────────────────────
export type ExampleItem = z.infer<typeof exampleItemSchema>;
export type ExampleCreatedItem = z.infer<typeof exampleCreatedItemSchema>;
export type ExamplePaginatedList = z.infer<typeof examplePaginatedListSchema>;
/** @public Template API: the pagination block a list endpoint returns, reused downstream. */
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;
export type CreateExampleResponse = z.infer<typeof createExampleResponseSchema>;
export type GetExampleByIdResponse = z.infer<
  typeof getExampleByIdResponseSchema
>;
export type ListExampleResponse = z.infer<typeof listExampleResponseSchema>;
export type UpdateExampleResponse = z.infer<typeof updateExampleResponseSchema>;
export type DeleteExampleResponse = z.infer<typeof deleteExampleResponseSchema>;
