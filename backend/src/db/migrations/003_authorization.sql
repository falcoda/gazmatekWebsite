-- Authorization (layered model):
--   * a global platform role on users          -> requireRole()
--   * per-organization membership roles (tenant) -> requireMembership()
-- This is a minimal, reusable baseline. Extend the org schema (invitations,
-- settings, …) per project; the middleware/policy primitives stay the same.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('admin', 'member'));

CREATE TABLE IF NOT EXISTS organizations (
  organization_id BIGSERIAL PRIMARY KEY,
  name            TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_members (
  organization_id BIGINT NOT NULL
    REFERENCES organizations(organization_id) ON DELETE CASCADE,
  user_id         BIGINT NOT NULL
    REFERENCES users(user_id) ON DELETE CASCADE,
  role            TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('owner', 'admin', 'member')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_organization_members_user_id
  ON organization_members(user_id);
