-- 2026-12-16 · Telemetry bot flag & session id (AI action plan B1/A2)
-- Adds funnel session attribution and keeps bot rows out of the human funnel.
-- Idempotent-safe: run once; column-exists errors are caught by the caller.
ALTER TABLE usage_events ADD COLUMN is_bot INTEGER NOT NULL DEFAULT 0;
ALTER TABLE usage_events ADD COLUMN session_id TEXT;
CREATE INDEX IF NOT EXISTS idx_usage_events_created ON usage_events(created_at);
CREATE INDEX IF NOT EXISTS idx_usage_events_type_day ON usage_events(event_type, substr(created_at, 1, 10));
