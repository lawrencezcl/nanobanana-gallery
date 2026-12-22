# BananaGallery.art Production Baseline, Data Schema & Rollback Runbook

> Last updated: 2026-04-21 · Schema Version: `1.0`

## 1. Production Architecture Baseline

- **Primary Domain**: `https://bananagallery.art` (`www.bananagallery.art` 301-redirects to apex)
- **Hosting Runtime**: Cloudflare Pages (`nanobanana-gallery`, production branch `main`) + Cloudflare Pages Functions (`/functions/**`)
- **Edge Middleware**: `functions/_middleware.ts`
  - Streams Edge-SSR semantic HTML into `#root` and route-specific `<title>`, `<meta>`, `canonical`, `hreflang`, `og:image`, and JSON-LD for crawlers.
  - Enforces HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy-Report-Only`.
  - Enforces `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` on `/admin*`, `/account*`, `/login*`, `/api/*`, and `*.pages.dev` previews.
- **Core Public Routes (Preserved)**:
  - `/` — Explore gallery, rotating HeroShowcase, 12-category filter bar, content-type filter (`Ready / Template / JSON`), masonry waterfall
  - `/prompt/:id` — Deep-linked prompt detail modal + Edge-SSR detail page + interactive Template Variable Filler
  - `/categories` & `/category/:slug` — 12 curated category hubs
  - `/3d` — Lazy-loaded Three.js 3D Architectural Pavilion (strictly code-split from homepage bundle, wrapped in ErrorBoundary + Static Exhibition fallback mode)
  - `/pricing`, `/login`, `/account`, `/about`, `/admin`
- **Discovery & Feeds**:
  - `/sitemap.xml` (index covering `/sitemap-core.xml` + `/sitemap-prompts-1.xml`..`/sitemap-prompts-11.xml`, 50,224 prompt URLs)
  - `/rss.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`
  - `/data/catalog-manifest.json` (single source of truth for all catalog metrics, `max-age=0, must-revalidate`)
  - `/data/catalog-audit-report.json` (automated quality scan & category integrity report)

## 2. Backend API Inventory

| Endpoint | Method | Auth / Security | Purpose |
| --- | --- | --- | --- |
| `/api/v1/prompts` | `GET` | Public, 60 req/min rate limit, cursor pagination | Versioned read-only JSON catalog (`schemaVersion: "1.0"`) |
| `/api/subscribe` | `POST` | Public, rate limited, email + consent validation | Weekly newsletter signup |
| `/api/takedown` | `POST` | Public, rate limited, SSRF-safe HTTPS URL validation | Auditable copyright takedown intake with 24h SLA deadline |
| `/api/auth/request-link` | `POST` | Public, rate limited | Passwordless Magic Link request |
| `/api/auth/verify` | `POST` | Signed 15-min single-purpose token | Issues `HttpOnly; Secure; SameSite=Lax` member session cookie |
| `/api/auth/me` | `GET` | Member session | Returns user profile + server-computed entitlements |
| `/api/auth/logout` | `POST` | Member session | Clears session cookie |
| `/api/auth/keys` | `GET/POST/DELETE` | Member session + CSRF Origin check | Manage SHA-256 hashed Studio/Pro API keys (raw key shown once) |
| `/api/bookmarks` | `GET/POST` | Member session + CSRF Origin check | Cloud bookmark sync (reconciles additions & deletions atomically) |
| `/api/export` | `POST` | Member session + CSRF Origin check + server entitlement check | UTF-8 CSV or versioned JSON (`schemaVersion: "1.0"`) prompt export |
| `/api/billing/checkout` | `POST` | Member session + CSRF Origin check | Creates a Creem.io Live checkout for Pro, Studio, or the one-time Prompt Pack |
| `/api/billing/webhook` | `POST` | Creem `creem-signature` HMAC-SHA256 + `billing_events` idempotency table | Handles checkout, subscription activation, cancellation, expiry, and refunds |
| `/api/billing/prompt-pack` | `GET` | Member session + prompt-pack entitlement | Downloads the Top 500 curated prompt pack as JSON or CSV |
| `/api/admin/*` | `POST` | Isolated admin auth (HMAC-SHA256) | Internal operations endpoints |

## 3. Environment Variables & Secrets (Names Only)

Configure in Cloudflare Pages → Settings → Environment Variables (never commit values):

- **Core / Signing**: `AUTH_SECRET`, `SITE_ORIGIN`, `ADMIN_PASSWORD_HASH` (or admin secret)
- **Cloudflare D1 Binding**: `DB` (optional graceful fallback to in-memory store when unbound)
- **Email Delivery**: `RESEND_API_KEY`, `RESEND_FROM`
- **Creem.io Live Billing**: `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_API_BASE_URL` (optional, default `https://api.creem.io`), `CREEM_PRODUCT_PRO_MONTHLY`, `CREEM_PRODUCT_PRO_YEARLY`, `CREEM_PRODUCT_STUDIO_MONTHLY`, `CREEM_PRODUCT_STUDIO_YEARLY`, `CREEM_PRODUCT_PROMPT_PACK`

## 4. D1 Database Tables & Backup Procedure

Tables initialized idempotently via `ensureGrowthTables(env)` in `functions/api/_growthShared.ts`:
1. `users` (`id`, `email`, `plan`, `plan_expires_at`, `stripe_customer_id`, `created_at`)
2. `bookmarks` (`user_id`, `case_id`, `collection`, `created_at`)
3. `subscribers` (`email`, `lang`, `source`, `created_at`)
4. `billing_events` (`event_id`, `event_type`, `email`, `processed_at`) — webhook replay protection
5. `takedown_tickets` (`id`, `case_id`, `reporter_name`, `reporter_email`, `source_url`, `reason`, `status`, `sla_deadline_at`, `created_at`)
6. `api_keys` (`id`, `user_id`, `name`, `key_prefix`, `key_hash`, `created_at`, `revoked_at`)

### Backup & Export Procedure
- **Static Catalog**: All 51 catalog shards (`public/data/shard-*.json`), `public/data/seed-catalog.json`, and `public/data/catalog-manifest.json` are version-controlled in Git (`main`).
- **D1 Database**: Export a snapshot prior to any destructive migration via:
  ```bash
  wrangler d1 export <D1_DATABASE_NAME> --remote --output=backup-$(date +%Y%m%d).sql
  ```

## 5. Catalog Reconciliation & Release Checklist

Before every production deploy:
1. Run catalog audit & SEO regeneration:
   ```bash
   npx tsx scripts/audit-catalog.ts && node scripts/generate-seo-assets.mjs
   ```
2. Verify unit tests, TypeScript check, lint, and production build:
   ```bash
   npx tsx --test src/lib/core.test.ts
   npm run lint
   npm run build
   ```
3. Confirm `dist/assets/aistudio` is removed prior to deploying `dist/`.
4. Deploy to Cloudflare Pages (`nanobanana-gallery`, branch `main`) and purge Cloudflare cache.
5. Run live verification:
   ```bash
   bash scripts/audit-seo.sh https://bananagallery.art
   ```

## 6. Incident Rollback Procedure

1. **Instant Rollback (< 30 seconds)**: In Cloudflare Dashboard → Workers & Pages → `nanobanana-gallery` → Deployments, click **Rollback to this deployment** on the last known-good production deployment.
2. **Git Rollback**:
   ```bash
   git revert <bad_commit_sha>
   git push origin main
   ```
3. **Cache Invalidation**: Purge Cloudflare zone cache immediately after rollback so Edge-SSR HTML and `catalog-manifest.json` reflect the reverted release.
