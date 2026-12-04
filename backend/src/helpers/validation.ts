import { ERROR_MESSAGES } from "@src/helpers/error/constants";
import { ValidationError } from "@src/helpers/error/errors";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z } from "zod";

/**
 * Per-part Zod schemas for a single route. Each part is optional; only the
 * provided parts are parsed and narrowed.
 */
export interface RequestSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

/**
 * A request whose `body`/`query`/`params` have already been validated and
 * narrowed by {@link validateRequest}. Use it in controllers to read fully
 * typed input without manual casts.
 *
 * It deliberately bypasses Express's `ParsedQs`/`ParamsDictionary` constraints
 * so that coerced values (e.g. a `z.coerce.number()` query param) keep their
 * real runtime type instead of forcing an `as unknown as` cast at the call site.
 *
 * @example
 * type CreateBody = z.infer<typeof createBodySchema>;
 * async add(req: ValidatedRequest<CreateBody>, res: Response, next: NextFunction)
 */
export type ValidatedRequest<
  Body = unknown,
  Query = unknown,
  Params = unknown,
> = Omit<Request, "body" | "query" | "params"> & {
  body: Body;
  query: Query;
  params: Params;
};

/**
 * Adapts a controller handler that expects a {@link ValidatedRequest} into a
 * plain Express `RequestHandler`.
 *
 * Express types `req.query`/`req.params` as `ParsedQs`/`ParamsDictionary`, which
 * are contravariantly incompatible with coerced types (e.g. a
 * `z.coerce.number()` query param). This adapter is the single, intentional
 * boundary cast that lets validated input flow into handlers without scattering
 * `as unknown as` across controllers. Use it in the domain assembler
 * (`controllers/<x>/index.ts`) when wiring handlers, paired with the matching
 * `validateRequest(...)` on the route.
 */
export const validated = <
  Body = unknown,
  Query = unknown,
  Params = unknown,
  ResBody = unknown,
>(
  handler: (
    req: ValidatedRequest<Body, Query, Params>,
    res: Response<ResBody>,
    next: NextFunction,
  ) => void | Promise<void>,
): RequestHandler => handler as unknown as RequestHandler;

const formatZodError = (error: z.ZodError) =>
  error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));

/**
 * Express middleware that validates the request against the provided Zod
 * schemas and replaces each validated part with its parsed (coerced, defaulted)
 * value. On failure it forwards a {@link ValidationError} to the error handler.
 *
 * Pair it at the route level with a controller typed via {@link ValidatedRequest}
 * derived from the same schemas, so the schema is the single source of truth for
 * runtime validation and compile-time types alike.
 */
export const validateRequest = (schemas: RequestSchemas): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }

      // Express 5 exposes `req.query`/`req.params` through getters, so they must
      // be redefined rather than assigned to persist the parsed value.
      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query);
        Object.defineProperty(req, "query", {
          value: parsedQuery,
          writable: true,
          configurable: true,
        });
      }

      if (schemas.params) {
        const parsedParams = schemas.params.parse(req.params);
        Object.defineProperty(req, "params", {
          value: parsedParams,
          writable: true,
          configurable: true,
        });
      }

      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        next(
          new ValidationError(
            ERROR_MESSAGES.REQUEST_VALIDATION_FAILED,
            formatZodError(error),
          ),
        );
        return;
      }

      next(error);
    }
  };
};
