import { OrganizationCRUD } from "@src/controllers/organization/organizationCRUD";
import { UnauthorizedError } from "@src/helpers/error/errors";
import type OrganizationService from "@src/services/organization/organizationService";
import type { NextFunction, Response } from "express";

const makeRes = (): Response => {
  const res = { status: jest.fn(), json: jest.fn() } as unknown as Response;
  (res.status as jest.Mock).mockReturnValue(res);
  return res;
};

describe("OrganizationCRUD", () => {
  const mockService = {
    getById: jest.fn(),
  } as unknown as jest.Mocked<OrganizationService>;
  const crud = new OrganizationCRUD(mockService);
  const next = jest.fn() as NextFunction;

  afterEach(() => jest.clearAllMocks());

  it("returns the organization and the caller's membership", async () => {
    const organization = {
      organization_id: 5,
      name: "Acme",
      created_at: new Date(),
    };
    (mockService.getById as jest.Mock).mockResolvedValue(organization);

    const req = {
      membership: { organizationId: 5, role: "owner" },
    } as unknown as Parameters<typeof crud.getById>[0];
    const res = makeRes();

    await crud.getById(req, res, next);

    expect(mockService.getById).toHaveBeenCalledWith(5);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      organization,
      membership: { organizationId: 5, role: "owner" },
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("calls next(UnauthorizedError) when membership is missing", async () => {
    const req = {} as unknown as Parameters<typeof crud.getById>[0];

    await crud.getById(req, makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    expect(mockService.getById).not.toHaveBeenCalled();
  });

  it("calls next(error) when the service throws", async () => {
    (mockService.getById as jest.Mock).mockRejectedValue(new Error("db error"));
    const req = {
      membership: { organizationId: 5, role: "owner" },
    } as unknown as Parameters<typeof crud.getById>[0];

    await crud.getById(req, makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });
});
