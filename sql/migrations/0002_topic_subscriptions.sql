-- BananaGallery.art Migration 0002: Topic-based Daily/Weekly Email Digest Subscriptions
-- Apply via: wrangler d1 execute bananagallery-db --remote --file=sql/migrations/0002_topic_subscriptions.sql

ALTER TABLE subscribers ADD COLUMN topics_json TEXT NOT NULL DEFAULT '["all"]';
ALTER TABLE subscribers ADD COLUMN frequency TEXT NOT NULL DEFAULT 'weekly'; -- daily | weekly
ALTER TABLE subscribers ADD COLUMN pref_token TEXT;
ALTER TABLE subscribers ADD COLUMN last_sent_at TEXT;
ALTER TABLE subscribers ADD COLUMN digest_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE subscribers ADD COLUMN updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_subscribers_freq_status ON subscribers(status, frequency);
CREATE INDEX IF NOT EXISTS idx_subscribers_pref_token ON subscribers(pref_token);

CREATE TABLE IF NOT EXISTS digest_runs (
  id TEXT PRIMARY KEY,
  cadence TEXT NOT NULL, -- daily | weekly | manual
  provider TEXT NOT NULL, -- resend | brevo | cloudflare_email | smtp_relay | dry_run
  eligible_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS takedown_tickets (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  reporter_email TEXT NOT NULL,
  source_url TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  submitted_at TEXT NOT NULL,
  sla_deadline_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TEXT NOT NULL
);
