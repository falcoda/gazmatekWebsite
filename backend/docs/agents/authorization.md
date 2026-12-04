# Authorization

When to read this: before you add a role check, an org-scoped (multi-tenant)
route, or touch `src/middleware/auth/authorize.ts`,
`src/helpers/authorization.ts`, the `users.role` / `organization_members`
schema (`003_authorization.sql`) or the `USER_ROLE` / `ORG_ROLE` constants.
This is the detail behind Rule 6 in the
[backend map](../../AGENTS.md#rule-6-authorize-through-the-shared-primitives-never-ad-hoc).

## Rule 6: Authorize through the shared primitives, never ad hoc

- guard routes with `requireRole` / `requireMembership` and assert tenant
  ownership in services with `assertSameTenant` — never scatter inline role/tenant checks
- the tenant id always comes from the `:orgId` URL param; use `USER_ROLE` / `ORG_ROLE` constants, never raw strings

## Authorization

Authentication answers "who are you" (see [auth.md](auth.md)); **authorization**
answers "are you allowed". The template ships a layered model and reusable
primitives — never re-implement ad-hoc role checks scattered across services.

Layers:

- **Global role** — `users.role` (`USER_ROLE`: `admin` | `member`), platform-wide.
- **Per-tenant membership** — `organization_members.role` (`ORG_ROLE`:
  `owner` | `admin` | `member`), scoped to an organization.

Both come from migration `003_authorization.sql`; the role values are centralised
in `USER_ROLE` / `ORG_ROLE` (`src/helpers/constants.ts`).

### Route guards (coarse-grained)

`src/middleware/auth/authorize.ts`, placed after `authenticate(pool)`:

- `requireRole(pool, ...roles)` — checks the global `users.role`.
- `requireMembership(pool, ...roles)` — resolves the tenant from the `:orgId`
  URL param, loads the user's membership role, and (when roles are given)
  requires one of them. On success it sets `req.membership = { organizationId,
  role }`. No roles given means "any member".

```ts
// platform-level
router.delete("/users/:id", authenticate(pool), requireRole(pool, USER_ROLE.ADMIN), ctrl.remove);

// multi-tenant — tenant id always comes from the :orgId path segment
router.get("/organizations/:orgId/events", authenticate(pool), requireMembership(pool), ctrl.list);
router.post(
  "/organizations/:orgId/events",
  authenticate(pool),
  requireMembership(pool, ORG_ROLE.OWNER, ORG_ROLE.ADMIN),
  ctrl.create,
);
```

### Service-layer policy (fine-grained)

`src/helpers/authorization.ts`, for checks a route guard can't express:

- `assertRole(role, allowed)` — stricter/late role checks inside a service.
- `assertSameTenant(resourceOrgId, tenantOrgId)` — the last line of defence
  against cross-tenant access via a guessed resource id. Call it after loading a
  resource, comparing its org against `req.membership.organizationId`.

### Rules

- tenant id is **always** the `:orgId` path segment — never a body field or an
  unverified header
- guard the route AND assert tenant ownership in the service for any resource
  fetched by id (defence in depth)
- use `USER_ROLE` / `ORG_ROLE` constants, never raw role strings
- extend the org schema (invitations, settings, …) per project; the guards and
  policy helpers stay unchanged

Worked example: `src/routes/organization.ts` wires `GET /api/organizations/:orgId`
through `authenticate(pool) → requireMembership(pool)` and reads the resulting
`req.membership` in the controller — copy that shape for any org-scoped resource.
The `db:seed` data (`003_seed_template_authorization.sql`) makes
`template@example.com` a platform `admin` and the owner of a demo organization,
and `004_seed_template_password.sql` gives it the dev-only password
`template-password`, so the guards are exercisable out of the box.
