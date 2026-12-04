/* @name getUserByApiKey */
-- Get active user by hashed API key (the raw key is hashed before this lookup).
SELECT u.user_id, u.email
FROM user_api_keys ak
JOIN users u ON u.user_id = ak.user_id
WHERE ak.api_key_hash = :apiKeyHash!
  AND ak.is_active = TRUE;
