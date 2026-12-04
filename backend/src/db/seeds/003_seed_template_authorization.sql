-- Dev-only authorization demo data: promote the template user to a platform
-- admin, create a demo organization, and make the user its owner. Lets you
-- exercise requireRole('admin') and requireMembership out of the box.
UPDATE users
SET role = 'admin'
WHERE email = 'template@example.com';

INSERT INTO organizations (name)
SELECT 'Template Organization'
WHERE NOT EXISTS (
  SELECT 1 FROM organizations WHERE name = 'Template Organization'
);

INSERT INTO organization_members (organization_id, user_id, role)
SELECT o.organization_id, u.user_id, 'owner'
FROM organizations o
CROSS JOIN users u
WHERE o.name = 'Template Organization'
  AND u.email = 'template@example.com'
ON CONFLICT (organization_id, user_id) DO NOTHING;
