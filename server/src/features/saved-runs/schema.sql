CREATE SCHEMA IF NOT EXISTS kairo_private;

CREATE TABLE IF NOT EXISTS kairo_private.saved_runs (
    run_id text PRIMARY KEY,
    owner_id text NOT NULL,
    idempotency_key text NOT NULL,
    created_at timestamptz NOT NULL,
    snapshot_version integer NOT NULL,
    request jsonb NOT NULL,
    response jsonb NOT NULL,
    UNIQUE (owner_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS saved_runs_owner_created_at
    ON kairo_private.saved_runs (owner_id, created_at DESC, run_id DESC);
