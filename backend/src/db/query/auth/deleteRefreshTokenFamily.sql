/* @name deleteRefreshTokenFamily */
-- Revoke an entire refresh-token family (every rotation descended from one
-- login). Used on reuse detection to force re-authentication of the whole chain.
DELETE FROM refresh_tokens
WHERE family_id = :familyId!
RETURNING token_id;
