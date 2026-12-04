import ExampleController from "@src/controllers/example";
import pool from "@src/db/dbConnect";
import { validateRequest } from "@src/helpers/validation";
import { authenticate } from "@src/middleware/auth/authenticate";
import {
  createExampleBodySchema,
  deleteExampleBodySchema,
  exampleByIdParamsSchema,
  listExamplesQuerySchema,
  updateExampleBodySchema,
} from "@src/schemas/example";
import { Router } from "express";

const exampleRouter = Router();
const exampleController = new ExampleController(pool);

/**
 * ⭐ TEMPLATE ROUTES — reference resource (route → controller → service).
 *
 * Routes stay thin: `authenticate` + Zod request validation + controller. The
 * OpenAPI documentation for these routes is declared schema-first in
 * `src/openapi/example.ts` (derived from the same Zod schemas), so it can never
 * drift from the runtime contract — there is no `@swagger` JSDoc to maintain.
 *
 * STRICT RULE: all SQL lives in `src/db/query/example/` via pgtyped; never write
 * raw SQL in routes/controllers, keep business logic in services.
 */
exampleRouter.post(
  "/",
  authenticate(pool),
  validateRequest({ body: createExampleBodySchema }),
  exampleController.add,
);
exampleRouter.get(
  "/",
  authenticate(pool),
  validateRequest({ query: listExamplesQuerySchema }),
  exampleController.list,
);
exampleRouter.get(
  "/:id",
  authenticate(pool),
  validateRequest({ params: exampleByIdParamsSchema }),
  exampleController.getById,
);
exampleRouter.put(
  "/",
  authenticate(pool),
  validateRequest({ body: updateExampleBodySchema }),
  exampleController.update,
);
exampleRouter.delete(
  "/",
  authenticate(pool),
  validateRequest({ body: deleteExampleBodySchema }),
  exampleController.delete,
);

export default exampleRouter;
