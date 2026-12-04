import { validated } from "@src/helpers/validation";
import ExampleService from "@src/services/example/exampleService";
import type { RequestHandler } from "express";
import type { Pool } from "pg";

import ExampleCRUD from "./exampleCRUD";

class ExampleController {
  add: RequestHandler;
  getById: RequestHandler;
  list: RequestHandler;
  update: RequestHandler;
  delete: RequestHandler;

  constructor(db: Pool) {
    const exampleService = new ExampleService(db);
    const exampleCRUD = new ExampleCRUD(exampleService);

    // `validated(...)` adapts each ValidatedRequest-typed handler into a plain
    // Express RequestHandler — the one place the boundary cast lives.
    this.add = validated(exampleCRUD.add.bind(exampleCRUD));
    this.getById = validated(exampleCRUD.getById.bind(exampleCRUD));
    this.list = validated(exampleCRUD.list.bind(exampleCRUD));
    this.update = validated(exampleCRUD.update.bind(exampleCRUD));
    this.delete = validated(exampleCRUD.delete.bind(exampleCRUD));
  }
}

export default ExampleController;
