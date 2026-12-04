import { z } from "zod";

/**
 * ⭐ SHARED RESPONSE SCHEMAS
 *
 * Cross-domain response contracts. Like every other schema in this template,
 * they are the single source of truth: controllers derive their response types
 * with `z.infer`, and `src/openapi/` derives the OpenAPI document with
 * `zod-openapi`. Never re-declare these shapes by hand.
 */

/**
 * Generic `{ message: string }` body returned by mutations that acknowledge an
 * action without echoing an entity (logout, password reset, …).
 */
export const messageResponseSchema = z.object({
  message: z.string().describe("Human-readable acknowledgement of the action"),
});

/**
 * Shape produced by the global error handler when Zod request validation fails.
 * Mirrors the output of `validateRequest`'s `formatZodError`.
 */
export const validationErrorResponseSchema = z.object({
  message: z.string().describe("Summary of why the request was rejected"),
  details: z
    .array(
      z.object({
        path: z.string().describe("Dotted path to the offending field"),
        message: z.string().describe("Why this field failed validation"),
      }),
    )
    .optional()
    .describe("Per-field validation errors, when available"),
});
