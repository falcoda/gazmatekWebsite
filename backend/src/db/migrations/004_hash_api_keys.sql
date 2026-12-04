-- Store API keys hashed (SHA-256 hex), consistent with refresh/reset tokens.
-- The plaintext key is shown to the operator once at generation and never
-- persisted; the DB only ever holds its hash.

ALTER TABLE user_api_keys
  ADD COLUMN IF NOT EXISTS api_key_hash TEXT;

-- Backfill any pre-existing plaintext keys. `encode(sha256(x::bytea),'hex')`
-- matches hashToken() (SHA-256 hex of the UTF-8 bytes) in src/helpers/crypto.ts.
UPDATE user_api_keys
SET api_key_hash = encode(sha256(api_key::bytea), 'hex')
WHERE api_key_hash IS NULL
  AND api_key IS NOT NULL;

ALTER TABLE user_api_keys
  ALTER COLUMN api_key_hash SET NOT NULL;

-- Drop the plaintext column (and its UNIQUE constraint) now that it is hashed.
ALTER TABLE user_api_keys
  DROP COLUMN IF EXISTS api_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_api_keys_api_key_hash
  ON user_api_keys(api_key_hash);
