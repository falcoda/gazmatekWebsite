jest.mock("@src/db/query/organization/getOrganizationById.types", () => ({
  getOrganizationById: { run: jest.fn() },
}));

import { getOrganizationById } from "@src/db/query/organization/getOrganizationById.types";
import { NotFoundError } from "@src/helpers/error/errors";
import { OrganizationService } from "@src/services/organization/organizationService";
import type { Pool } from "pg";

const mockRun = getOrganizationById.run as jest.Mock;

describe("OrganizationService", () => {
  const service = new OrganizationService({} as Pool);

  afterEach(() => jest.clearAllMocks());

  it("returns the organization by id (numeric id coerced)", async () => {
    const createdAt = new Date();
    mockRun.mockResolvedValue([
      { organization_id: "5", name: "Acme", created_at: createdAt },
    ]);

    await expect(service.getById(5)).resolves.toEqual({
      organization_id: 5,
      name: "Acme",
      created_at: createdAt,
    });
    expect(mockRun).toHaveBeenCalledWith(
      { organizationId: 5 },
      expect.anything(),
    );
  });

  it("throws NotFoundError when the organization does not exist", async () => {
    mockRun.mockResolvedValue([]);

    await expect(service.getById(999)).rejects.toBeInstanceOf(NotFoundError);
  });
});
