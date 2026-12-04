jest.mock("@src/db/query/authorization/getUserGlobalRole.types", () => ({
  getUserGlobalRole: { run: jest.fn() },
}));
jest.mock(
  "@src/db/query/authorization/getOrganizationMembership.types",
  () => ({
    getOrganizationMembership: { run: jest.fn() },
  }),
);

import { getOrganizationMembership } from "@src/db/query/authorization/getOrganizationMembership.types";
import { getUserGlobalRole } from "@src/db/query/authorization/getUserGlobalRole.types";
import { ORG_ROLE, USER_ROLE } from "@src/helpers/constants";
import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from "@src/helpers/error/errors";
import { requireMembership, requireRole } from "@src/middleware/auth/authorize";
import type { NextFunction, Request, Response } from "express";
import type { Pool } from "pg";

const mockGetUserGlobalRole = getUserGlobalRole as jest.Mocked<
  typeof getUserGlobalRole
>;
const mockGetOrganizationMembership = getOrganizationMembership as jest.Mocked<
  typeof getOrganizationMembership
>;

const pool = {} as Pool;
const res = {} as Response;

const makeReq = (overrides: Partial<Request>): Request =>
  ({
    user: { id: 1 },
    params: {},
    ...overrides,
  }) as unknown as Request;

describe("requireRole", () => {
  afterEach(() => jest.clearAllMocks());

  it("calls next() when the global role is allowed", async () => {
    (mockGetUserGlobalRole.run as jest.Mock).mockResolvedValue([
      { role: USER_ROLE.ADMIN },
    ]);
    const next = jest.fn() as NextFunction;

    await requireRole(pool, USER_ROLE.ADMIN)(makeReq({}), res, next);

    expect(next).toHaveBeenCalledWith();
  });

  it("calls next(ForbiddenError) when the role is not allowed", async () => {
    (mockGetUserGlobalRole.run as jest.Mock).mockResolvedValue([
      { role: USER_ROLE.MEMBER },
    ]);
    const next = jest.fn() as NextFunction;

    await requireRole(pool, USER_ROLE.ADMIN)(makeReq({}), res, next);

    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
  });

  it("calls next(UnauthorizedError) when there is no authenticated user", async () => {
    const next = jest.fn() as NextFunction;

    await requireRole(pool, USER_ROLE.ADMIN)(
      makeReq({ user: undefined }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    expect(mockGetUserGlobalRole.run).not.toHaveBeenCalled();
  });
});

describe("requireMembership", () => {
  afterEach(() => jest.clearAllMocks());

  it("attaches req.membership and calls next() for an allowed role", async () => {
    (mockGetOrganizationMembership.run as jest.Mock).mockResolvedValue([
      { role: ORG_ROLE.OWNER },
    ]);
    const next = jest.fn() as NextFunction;
    const req = makeReq({ params: { orgId: "42" } });

    await requireMembership(pool, ORG_ROLE.OWNER, ORG_ROLE.ADMIN)(
      req,
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith();
    expect(req.membership).toEqual({
      organizationId: 42,
      role: ORG_ROLE.OWNER,
    });
    expect(mockGetOrganizationMembership.run).toHaveBeenCalledWith(
      { organizationId: 42, userId: 1 },
      pool,
    );
  });

  it("allows any member when no roles are required", async () => {
    (mockGetOrganizationMembership.run as jest.Mock).mockResolvedValue([
      { role: ORG_ROLE.MEMBER },
    ]);
    const next = jest.fn() as NextFunction;

    await requireMembership(pool)(
      makeReq({ params: { orgId: "7" } }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });

  it("calls next(ForbiddenError) when the user is not a member", async () => {
    (mockGetOrganizationMembership.run as jest.Mock).mockResolvedValue([]);
    const next = jest.fn() as NextFunction;

    await requireMembership(pool)(
      makeReq({ params: { orgId: "7" } }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
  });

  it("calls next(ForbiddenError) when the member role is insufficient", async () => {
    (mockGetOrganizationMembership.run as jest.Mock).mockResolvedValue([
      { role: ORG_ROLE.MEMBER },
    ]);
    const next = jest.fn() as NextFunction;

    await requireMembership(pool, ORG_ROLE.OWNER)(
      makeReq({ params: { orgId: "7" } }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
  });

  it("calls next(ValidationError) when :orgId is not a valid id", async () => {
    const next = jest.fn() as NextFunction;

    await requireMembership(pool)(
      makeReq({ params: { orgId: "abc" } }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith(expect.any(ValidationError));
    const error = (next as jest.Mock).mock.calls[0][0] as ValidationError;
    expect(error.message).toBe("Request validation failed");
    expect(error.details).toEqual([
      { path: "orgId", message: "orgId must be a positive integer" },
    ]);
    expect(mockGetOrganizationMembership.run).not.toHaveBeenCalled();
  });

  it("calls next(UnauthorizedError) when there is no authenticated user", async () => {
    const next = jest.fn() as NextFunction;

    await requireMembership(pool)(
      makeReq({ user: undefined, params: { orgId: "7" } }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });
});
