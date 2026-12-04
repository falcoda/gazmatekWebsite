/* @name createRefreshToken */
-- Store a new refresh token for a user. A NULL :familyId starts a fresh family
-- (login / register); rotation passes the rotated token's family so the whole
-- chain can be revoked together on reuse detection.
INSERT INTO refresh_tokens (user_id, token, expires_at, family_id)
VALUES (:userId!, :token!, :expiresAt!, COALESCE(:familyId, gen_random_uuid()))
RETURNING token_id, token, expires_at, family_id;
