-- AUTH-004: refresh-token rotation reuse detection.
--
-- Every refresh token issued from a single login belongs to one "family", and a
-- token is stamped `used_at` when it is rotated (instead of being deleted). If
-- an already-rotated token is replayed (used_at set), that signals theft, so the
-- whole family is revoked — logging the attacker and the victim out and forcing
-- a fresh login.
ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS family_id UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS used_at   TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_id
  ON refresh_tokens(family_id);
