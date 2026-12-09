# NanoBanana Gallery

Bilingual (中文 / English) AI image & prompt inspiration archive for the **Nano Banana** model family (**Nano Banana 3**, **Nano Banana Pro**, **Nano Banana 2.1**).

## Features

- **Masonry Waterfall Gallery**: Responsive 4-column masonry layout across 12 curated visual categories with instant hover **Copy Prompt** and lazy-loaded media.
- **Bilingual Search & Multi-Facet Filters**: Search Chinese and English prompts, filter by 12 categories, model version (`Nano Banana 3` / `Pro` / `2.1`), aspect ratio (`1:1`, `3:4`, `4:3`, `16:9`, `9:16`), resolution (`1K`–`8K`), style tags, and sort by Latest, Popular, or Random Inspiration.
- **Case Detail & Prompt Anatomy**: High-resolution lightbox viewer with interactive bilingual **Prompt Anatomy** highlighting (Subject, Scene, Style, Camera, Lighting, Typography), C2PA / SynthID provenance disclosure, source attribution, and pHash/tag-based Similar Cases recommendations.
- **Admin Operations Console (`#/admin`)**: Live 4-hour sync pipeline monitor, on-demand incremental sync trigger running real 64-bit pHash + SimHash deduplication and quality gate checks, pending moderation review queue, 12-category balance monitor (40% throttle alert), and batch tag re-categorization.
- **Automated 4h Collector & Production Schema**:
  - `scripts/collect.mjs`: Incremental GitHub repository & prompt collector with dual-layer deduplication.
  - `.github/workflows/sync-cases.yml`: Scheduled every 4 hours (`0 */4 * * *`).
  - `functions/api/classify.ts`: Cloudflare Pages Function for server-side Gemini (`gemini-4-hydrogen`) 12-category auto-classification.
  - `sql/schema.sql`: PostgreSQL schema with `pg_trgm`, `pHash`, `SimHash`, `sync_runs`, and `dead_letter_cases`.

## Development

```bash
npm install
npm run dev
```

## Testing & Build

```bash
npx --yes tsx --test src/lib/core.test.ts
npm run lint
npm run build
```
