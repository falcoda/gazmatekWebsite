-- Dev-only login for the template user (a platform admin, see 003). The DB
-- stores only an argon2id hash; the plaintext password is `template-password`.
-- Never seed production: run `npm run db:seed` against a dev DB only.
UPDATE users
SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$76qizxx+Z9EbPX6IZqlRaw$TKSZDZpWdGCEXrWVLGA+TgkNl4EsQ8ZASW3J2Fw+4SY',
    updated_at = NOW()
WHERE email = 'template@example.com'
  AND password_hash IS NULL;
