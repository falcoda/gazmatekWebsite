import { validated } from "@src/helpers/validation";
import OrganizationService from "@src/services/organization/organizationService";
import type { RequestHandler } from "express";
import type { Pool } from "pg";

import OrganizationCRUD from "./organizationCRUD";

class OrganizationController {
  getById: RequestHandler;

  constructor(db: Pool) {
    const organizationService = new OrganizationService(db);
    const organizationCRUD = new OrganizationCRUD(organizationService);

    this.getById = validated(organizationCRUD.getById.bind(organizationCRUD));
  }
}

export default OrganizationController;
