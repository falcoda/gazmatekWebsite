import { assertRole, assertSameTenant } from "@src/helpers/authorization";
import { ORG_ROLE } from "@src/helpers/constants";
import { ForbiddenError } from "@src/helpers/error/errors";

describe("assertRole", () => {
  it("does not throw when the role is allowed", () => {
    expect(() =>
      assertRole(ORG_ROLE.OWNER, [ORG_ROLE.OWNER, ORG_ROLE.ADMIN]),
    ).not.toThrow();
  });

  it("throws ForbiddenError when the role is not allowed", () => {
    expect(() => assertRole(ORG_ROLE.MEMBER, [ORG_ROLE.OWNER])).toThrow(
      ForbiddenError,
    );
  });

  it("throws ForbiddenError when the role is undefined", () => {
    expect(() => assertRole(undefined, [ORG_ROLE.MEMBER])).toThrow(
      ForbiddenError,
    );
  });
});

describe("assertSameTenant", () => {
  it("does not throw when the resource belongs to the active tenant", () => {
    expect(() => assertSameTenant(42, 42)).not.toThrow();
    expect(() => assertSameTenant("42", 42)).not.toThrow();
  });

  it("throws ForbiddenError on a cross-tenant resource", () => {
    expect(() => assertSameTenant(7, 42)).toThrow(ForbiddenError);
  });
});
