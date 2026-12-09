-- NanoBanana Gallery PostgreSQL Schema (Spec §6.1)
-- Requires: CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- Requires: CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS categories (
  id SMALLINT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name_zh VARCHAR(64) NOT NULL,
  name_en VARCHAR(64) NOT NULL,
  expected_share SMALLINT NOT NULL DEFAULT 8,
  sort SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phash CHAR(16) NOT NULL,
  simhash CHAR(16) NOT NULL,
  image_url TEXT NOT NULL,
  thumb_urls JSONB NOT NULL DEFAULT '{}'::jsonb,
  prompt_text TEXT NOT NULL CHECK (char_length(prompt_text) >= 12),
  prompt_lang VARCHAR(8) NOT NULL DEFAULT 'en',
  prompt_len INT GENERATED ALWAYS AS (char_length(prompt_text)) STORED,
  category_id SMALLINT NOT NULL REFERENCES categories(id),
  style_tags TEXT[] NOT NULL DEFAULT '{}',
  model VARCHAR(32) NOT NULL DEFAULT 'unknown',
  source_url TEXT NOT NULL UNIQUE,
  source_type VARCHAR(16) NOT NULL CHECK (source_type IN ('github', 'prompt_site', 'social')),
  source_site VARCHAR(64) NOT NULL,
  author VARCHAR(128) NOT NULL DEFAULT 'community',
  width INT NOT NULL CHECK (width > 0),
  height INT NOT NULL CHECK (height > 0),
  aspect VARCHAR(8) NOT NULL,
  resolution VARCHAR(4) NOT NULL,
  quality_score SMALLINT NOT NULL DEFAULT 80 CHECK (quality_score BETWEEN 0 AND 100),
  has_c2pa BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'published', 'archived')),
  variant_of UUID NULL REFERENCES cases(id) ON DELETE SET NULL,
  views INT NOT NULL DEFAULT 0,
  copies INT NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger_type VARCHAR(16) NOT NULL DEFAULT 'cron_4h',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_sec INT NOT NULL DEFAULT 0,
  source_stats JSONB NOT NULL DEFAULT '[]'::jsonb,
  cases_new INT NOT NULL DEFAULT 0,
  cases_variant INT NOT NULL DEFAULT 0,
  cases_dup INT NOT NULL DEFAULT 0,
  cases_filtered INT NOT NULL DEFAULT 0,
  success_rate NUMERIC(5,2) NOT NULL DEFAULT 100.00,
  error_top JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS dead_letter_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID REFERENCES sync_runs(id) ON DELETE CASCADE,
  source_url TEXT,
  raw_payload JSONB NOT NULL,
  failure_reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes per Spec §6.1
CREATE INDEX IF NOT EXISTS idx_cases_phash ON cases USING btree (phash);
CREATE INDEX IF NOT EXISTS idx_cases_simhash ON cases USING btree (simhash);
CREATE INDEX IF NOT EXISTS idx_cases_prompt_trgm ON cases USING gin (prompt_text gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cases_category_published ON cases (category_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_cases_model ON cases (model);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases (status);
CREATE INDEX IF NOT EXISTS idx_cases_style_tags ON cases USING gin (style_tags);
