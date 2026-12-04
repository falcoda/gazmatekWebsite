/* @name markRefreshTokenUsed */
-- Atomically mark a refresh token as rotated. Only the first caller to present a
-- still-unused token gets a row back; a later presentation matches no row, which
-- the service treats as reuse of an already-rotated token.
UPDATE refresh_tokens
SET used_at = NOW()
WHERE token = :token!
AND used_at IS NULL
RETURNING token_id, user_id, family_id;
