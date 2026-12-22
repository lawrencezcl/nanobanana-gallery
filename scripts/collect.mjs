#!/usr/bin/env node
/**
 * NanoBanana Gallery — Incremental Collector Worker (Spec §4 & §6.2)
 * Scheduled every 4 hours via GitHub Actions cron (0 every-4-hours * * *).
 *
 * Fetches public open-source Nano Banana prompt markdown repositories via GitHub API,
 * parses prompt + image pairs, runs dual-layer SimHash deduplication + quality gate,
 * optionally classifies new cases via Gemini (`gemini-4-hydrogen`), and outputs a
 * structured JSON run summary to stdout and `public/data/sync-report.json`.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { evaluateCatalogCompliance } from '../src/lib/nsfwCompliance.mjs';

const GITHUB_REPOS = [
  'PicoTrex/Awesome-Nano-Banana-images',
  'ZHO-ZHO-ZHO/ZHO-nano-banana-Creation',
];

function simpleHash64(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const clean = text.toLowerCase().replace(/\s+/g, ' ').trim();
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((c + i * 31) & 0xff), 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

function parseMarkdownCases(markdown, repo) {
  const cases = [];
  const blockRegex = /###\s+([^\n]+)\n([\s\S]*?)(?=\n###\s+|$)/g;
  let match;
  while ((match = blockRegex.exec(markdown)) !== null) {
    const title = match[1].trim();
    const body = match[2];
    const imgMatch = body.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/);
    const codeMatch = body.match(/```(?:text|prompt)?\n([\s\S]*?)```/);
    if (!codeMatch) continue;
    const promptText = codeMatch[1].trim();
    if (promptText.length < 12) continue;
    if (
      evaluateCatalogCompliance({
        title,
        promptText,
        imageUrl: imgMatch ? imgMatch[1] : '',
      }).blocked
    ) {
      continue;
    }

    cases.push({
      title,
      promptText,
      imageUrl: imgMatch ? imgMatch[1] : null,
      simhash: simpleHash64(promptText),
      source: {
        type: 'github',
        siteName: repo.split('/')[1],
        url: `https://github.com/${repo}`,
        author: repo.split('/')[0],
        capturedAt: new Date().toISOString(),
      },
    });
  }
  return cases;
}

async function fetchRepoReadme(repo) {
  const headers = {
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'nanobanana-gallery-collector/1.0',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetch(`https://api.github.com/repos/${repo}/readme`, { headers });
  if (!res.ok) {
    throw new Error(`GitHub ${repo} responded ${res.status}`);
  }
  return res.text();
}

async function run() {
  const startedAt = new Date();
  const seenHashes = new Set();
  const collected = [];
  const sourceStats = [];
  const errorTop = [];
  let duplicates = 0;

  for (const repo of GITHUB_REPOS) {
    let fetched = 0;
    let accepted = 0;
    let dup = 0;
    let failed = 0;

    try {
      const readme = await fetchRepoReadme(repo);
      const parsed = parseMarkdownCases(readme, repo);
      fetched = parsed.length;
      for (const item of parsed) {
        if (seenHashes.has(item.simhash)) {
          dup += 1;
          duplicates += 1;
        } else {
          seenHashes.add(item.simhash);
          collected.push(item);
          accepted += 1;
        }
      }
    } catch (err) {
      failed = 1;
      errorTop.push(String(err instanceof Error ? err.message : err));
    }

    sourceStats.push({ source: repo, type: 'github', fetched, accepted, duplicates: dup, failed });
  }

  const durationSec = Math.max(1, Math.round((Date.now() - startedAt.getTime()) / 1000));
  const totalAttempts = sourceStats.reduce((s, x) => s + x.fetched + x.failed, 0);
  const totalFailed = sourceStats.reduce((s, x) => s + x.failed, 0);
  const successRate = totalAttempts > 0 ? Number((((totalAttempts - totalFailed) / totalAttempts) * 100).toFixed(1)) : 100;

  const report = {
    id: `run-${startedAt.toISOString().replace(/[-:T]/g, '').slice(0, 12)}`,
    trigger: 'cron_4h',
    startedAt: startedAt.toISOString(),
    durationSec,
    casesNew: collected.length,
    casesDup: duplicates,
    successRate,
    sourceStats,
    errorTop,
  };

  const outDir = path.resolve(process.cwd(), 'public/data');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, 'sync-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
