-- The user's GitHub OAuth token, encrypted with AES-256-GCM by the API
-- (format "v1:<iv>:<tag>:<ciphertext>", base64 parts). Never stored in plaintext so a DB
-- leak alone does not expose tokens; the key lives only in the TOKEN_ENCRYPTION_KEY env var.
ALTER TABLE users
  ADD COLUMN github_token_encrypted TEXT,
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
