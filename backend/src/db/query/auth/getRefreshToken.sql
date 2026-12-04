/* @name getRefreshToken */
-- Get a valid (non-expired) refresh token, its user, family and rotation state.
SELECT rt.token_id, rt.user_id, rt.token, rt.expires_at, rt.family_id, rt.used_at,
       u.email
FROM refresh_tokens rt
JOIN users u ON u.user_id = rt.user_id
WHERE rt.token = :token!
AND rt.expires_at > NOW();
