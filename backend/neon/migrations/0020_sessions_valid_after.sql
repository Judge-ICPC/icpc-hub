-- 0020_sessions_valid_after.sql: immediate access-token revocation cutoff (F3)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS sessions_valid_after timestamptz;
