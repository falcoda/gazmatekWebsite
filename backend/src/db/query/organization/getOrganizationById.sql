/* @name getOrganizationById */
-- Fetch an organization by id. Callers reach this only after requireMembership
-- has verified the authenticated user belongs to that organization.
SELECT organization_id, name, created_at
FROM organizations
WHERE organization_id = :organizationId!;
