-- BananaGallery.art Migration 0003: Creem prompt-pack entitlement
-- Apply via: wrangler d1 execute bananagallery-db --remote --file=sql/migrations/0003_creem_prompt_pack.sql

ALTER TABLE users ADD COLUMN prompt_pack_purchased_at TEXT;
ALTER TABLE users ADD COLUMN creem_customer_id TEXT;
