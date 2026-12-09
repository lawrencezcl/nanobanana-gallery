#!/usr/bin/env node
/**
 * Updates the canonical site origin across SEO files once you attach a custom domain
 * on Cloudflare Pages.
 *
 * Usage:
 *   node scripts/set-domain.mjs https://nanobananagallery.com
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const rawTarget = process.argv[2];
if (!rawTarget || !rawTarget.startsWith('https://')) {
  console.error('Usage: node scripts/set-domain.mjs https://your-domain.com');
  process.exit(1);
}

const nextOrigin = rawTarget.replace(/\/+$/, '');
const files = [
  'index.html',
  'public/robots.txt',
  'public/sitemap.xml',
  'public/llms.txt',
  'src/lib/seo.ts',
];

const originRegex = /https:\/\/nanobanana-gallery-dxo\.pages\.dev/g;

for (const rel of files) {
  const full = path.resolve(process.cwd(), rel);
  const content = await fs.readFile(full, 'utf8');
  const updated = content.replace(originRegex, nextOrigin);
  await fs.writeFile(full, updated, 'utf8');
  console.log(`Updated ${rel} -> ${nextOrigin}`);
}

console.log('\nDone! Commit, push, and redeploy to Cloudflare Pages, then submit /sitemap.xml in Google Search Console.');
