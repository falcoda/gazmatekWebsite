import type { OrganizationItem } from "@src/controllers/organization/types";
import { getOrganizationById } from "@src/db/query/organization/getOrganizationById.types";
import { NotFoundError } from "@src/helpers/error/errors";
import type { Pool } from "pg";

export class OrganizationService {
  constructor(private db: Pool) {}

  async getById(organizationId: number | string): Promise<OrganizationItem> {
    const rows = await getOrganizationById.run({ organizationId }, this.db);

    if (rows.length === 0) {
      throw new NotFoundError("Organization not found");
    }

    const row = rows[0];

    return {
      organization_id: Number(row.organization_id),
      name: row.name,
      created_at: row.created_at,
    };
  }
}

export default OrganizationService;
