/* @name getOrganizationMembership */
-- A user's role within an organization, used by requireMembership().
-- Returns no row when the user is not a member of that organization.
SELECT role
FROM organization_members
WHERE organization_id = :organizationId!
  AND user_id = :userId!;
