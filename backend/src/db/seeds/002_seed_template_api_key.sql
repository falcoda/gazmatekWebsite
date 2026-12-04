-- Dev-only API key for the template user. The DB stores only the SHA-256 hash;
-- the plaintext key is `test-api-key` (use it in the `x-api-key` header).
INSERT INTO user_api_keys (user_id, api_key_hash, is_active)
SELECT u.user_id, encode(sha256('test-api-key'::bytea), 'hex'), TRUE
FROM users u
WHERE u.email = 'template@example.com'
ON CONFLICT (api_key_hash) DO NOTHING;
