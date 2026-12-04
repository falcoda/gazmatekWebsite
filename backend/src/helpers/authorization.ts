import { ForbiddenError } from "@src/helpers/error/errors";

/**
 * Service-layer authorization helpers for fine-grained checks the route guards
 * (`requireRole` / `requireMembership`) can't express on their own — typically
 * resource ownership and cross-tenant isolation.
 */

/**
 * Asserts that `role` is one of `allowed`, throwing a 403 otherwise. Use inside
 * a service when an operation needs a stricter role than the route guard, or
 * when the role is only known after loading the resource.
 */
export function assertRole(
  role: string | undefined,
  allowed: ReadonlyArray<string>,
): void {
  if (!role || !allowed.includes(role)) {
    throw new ForbiddenError();
  }
}

/**
 * Asserts that a loaded resource belongs to the active tenant before acting on
 * it. This is the last line of defence against cross-tenant access via a
 * guessed/forged resource id, even when the route guard confirmed membership of
 * `tenantOrganizationId`.
 */
export function assertSameTenant(
  resourceOrganizationId: number | string,
  tenantOrganizationId: number | string,
): void {
  if (String(resourceOrganizationId) !== String(tenantOrganizationId)) {
    throw new ForbiddenError();
  }
}
