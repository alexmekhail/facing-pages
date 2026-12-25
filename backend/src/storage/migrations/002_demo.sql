-- 002_demo: private demo sessions, uploads stored in PostgreSQL, daily demo limits (docs/decisions.md D12, D13).

ALTER TABLE app_user ADD COLUMN is_demo boolean NOT NULL DEFAULT false;

-- Only a hash of the token is stored, so a database leak does not expose live sessions.
CREATE TABLE demo_session (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL UNIQUE REFERENCES app_user(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX demo_session_expires_idx ON demo_session (expires_at);

CREATE TABLE source_file (
  key        text PRIMARY KEY,
  data       bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE demo_usage (
  day        date PRIMARY KEY,
  sessions   integer NOT NULL DEFAULT 0,
  paragraphs integer NOT NULL DEFAULT 0
);
