import type {
  CreateExampleBody,
  CreateExampleResponse,
  DeleteExampleBody,
  DeleteExampleResponse,
  ExampleByIdParams,
  GetExampleByIdResponse,
  ListExampleResponse,
  ListExamplesQuery,
  UpdateExampleBody,
  UpdateExampleResponse,
} from "@src/controllers/example/types";
import { HTTP_STATUS } from "@src/helpers/error/constants";
import { logger } from "@src/helpers/logger";
import { EXAMPLE_SUCCESS_MESSAGES } from "@src/helpers/messages";
import type { ValidatedRequest } from "@src/helpers/validation";
import type ExampleService from "@src/services/example/exampleService";
import type { NextFunction, Response } from "express";

/**
 * Template-only CRUD controller used as a reference implementation.
 *
 * Each handler types its request with `ValidatedRequest<Body, Query, Params>`
 * using the inferred contracts from `controllers/example/types.ts`. Because the
 * route wires the matching `validateRequest({ ... })`, `req.body`/`req.query`/
 * `req.params` are already parsed and fully typed here — no manual casts.
 */
export class ExampleCRUD {
  constructor(private exampleService: ExampleService) {}

  async add(
    req: ValidatedRequest<CreateExampleBody>,
    res: Response<CreateExampleResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const example = await this.exampleService.createExample(req.body);

      logger.info("Example created", { example });
      res
        .status(HTTP_STATUS.CREATED)
        .json({ message: EXAMPLE_SUCCESS_MESSAGES.CREATED, example });
    } catch (error) {
      next(error);
    }
  }

  async getById(
    req: ValidatedRequest<unknown, unknown, ExampleByIdParams>,
    res: Response<GetExampleByIdResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const example = await this.exampleService.getById(req.params.id);
      res.status(HTTP_STATUS.OK).json(example);
    } catch (error) {
      next(error);
    }
  }

  async list(
    req: ValidatedRequest<unknown, ListExamplesQuery>,
    res: Response<ListExampleResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      // `page`/`limit` are coerced, defaulted and bounded by the route schema.
      const result = await this.exampleService.list(
        req.query.page,
        req.query.limit,
      );
      res.status(HTTP_STATUS.OK).json(result);
    } catch (error) {
      next(error);
    }
  }

  async update(
    req: ValidatedRequest<UpdateExampleBody>,
    res: Response<UpdateExampleResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const example = await this.exampleService.updateExample(req.body);

      logger.info("Example updated", { example });
      res
        .status(HTTP_STATUS.OK)
        .json({ message: EXAMPLE_SUCCESS_MESSAGES.UPDATED, example });
    } catch (error) {
      next(error);
    }
  }

  async delete(
    req: ValidatedRequest<DeleteExampleBody>,
    res: Response<DeleteExampleResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const example = await this.exampleService.deleteExample(req.body);

      logger.info("Example deleted", { example });
      res
        .status(HTTP_STATUS.OK)
        .json({ message: EXAMPLE_SUCCESS_MESSAGES.DELETED, example });
    } catch (error) {
      next(error);
    }
  }
}

export default ExampleCRUD;
