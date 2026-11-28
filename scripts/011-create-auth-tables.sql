-- Create single-owner auth tables for Uno-99 (Daffi Admin)
-- Run this once in Supabase SQL Editor for persistent auth, initial password setup, sessions, and profile photo on Vercel & localhost.

CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'admin',
  avatar TEXT,
  password_hash TEXT,
  password_initialized BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_sessions_user_id ON app_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_app_sessions_expires_at ON app_sessions(expires_at);

-- Allow Next.js server routes using NEXT_PUBLIC_SUPABASE_ANON_KEY to read/write auth tables
-- (matches the existing tasks & statuses tables in this project)
ALTER TABLE app_users DISABLE ROW LEVEL SECURITY;
ALTER TABLE app_sessions DISABLE ROW LEVEL SECURITY;

-- Seed single admin owner account (Daffi) awaiting first-time password setup
INSERT INTO app_users (id, name, email, role, avatar, password_hash, password_initialized)
VALUES ('u_daffi_admin', 'Daffi', 'daffiyashir@gmail.com', 'admin', NULL, NULL, FALSE)
ON CONFLICT (id) DO NOTHING;
