import { validationErrorResponseSchema } from "@src/schemas/shared";
import type { ZodType } from "zod";
import type {
  oas31,
  ZodOpenApiRequestBodyObject,
  ZodOpenApiResponseObject,
} from "zod-openapi";

/** Builds an "any one of these schemes" security requirement list. */
export const security = (
  ...schemes: string[]
): oas31.SecurityRequirementObject[] =>
  schemes.map((scheme) => ({ [scheme]: [] }));

/** A required `application/json` request body for a Zod schema. */
export const jsonBody = (schema: ZodType): ZodOpenApiRequestBodyObject => ({
  required: true,
  content: { "application/json": { schema } },
});

/** A `ValidationErrorResponse` body with a per-call description. */
export const validationError = (
  description: string,
): ZodOpenApiResponseObject => ({
  description,
  content: { "application/json": { schema: validationErrorResponseSchema } },
});
