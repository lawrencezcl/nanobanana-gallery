#!/usr/bin/env node
/**
 * Remove Creem-noncompliant NSFW / adult catalog records from published shards,
 * persist a denylist so 4h sync cannot reintroduce them, and rewrite manifest counts.
 *
 * Usage: node scripts/purge-nsfw-catalog.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  COMPLIANCE_DENYLIST_IDS,
  evaluateCatalogCompliance,
} from '../src/lib/nsfwCompliance.mjs';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');
const MANIFEST_PATH = path.join(DATA_DIR, 'catalog-manifest.json');
const DENYLIST_PATH = path.join(DATA_DIR, 'nsfw-denylist.json');
const REPORT_PATH = path.join(DATA_DIR, 'nsfw-compliance-report.json');

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function main() {
  const manifest = readJson(MANIFEST_PATH, null);
  if (!manifest) throw new Error(`Missing manifest at ${MANIFEST_PATH}`);

  const existingDenylist = readJson(DENYLIST_PATH, {
    ids: [...COMPLIANCE_DENYLIST_IDS],
    imageUrls: [],
    promptHashes: [],
  });

  const shardNames = (manifest.shards || []).filter((name) =>
    fs.existsSync(path.join(DATA_DIR, name)),
  );

  const removed = [];
  const borderline = [];
  const keptByShard = new Map();
  const categoryCounts = {};
  const modelCounts = {};
  for (let id = 1; id <= 12; id++) categoryCounts[String(id)] = 0;

  for (const shardName of shardNames) {
    const shardPath = path.join(DATA_DIR, shardName);
    const rows = JSON.parse(fs.readFileSync(shardPath, 'utf8'));
    const kept = [];
    for (const row of rows) {
      const result = evaluateCatalogCompliance(row, existingDenylist);
      if (result.blocked) {
        removed.push({
          id: row.id,
          shard: shardName,
          titleEn: row.tEn || '',
          titleZh: row.tZh || '',
          reason: result.reason,
          match: result.matches?.[0] || null,
          imageUrl: row.img || '',
          promptHash: row.sh || '',
        });
        continue;
      }
      kept.push(row);
      const catKey = String(row.cat || 1);
      categoryCounts[catKey] = (categoryCounts[catKey] || 0) + 1;
      const model = row.m || 'nano-banana-pro';
      modelCounts[model] = (modelCounts[model] || 0) + 1;
      if (result.borderline) {
        borderline.push({
          id: row.id,
          titleEn: row.tEn || '',
          titleZh: row.tZh || '',
          reason: result.reason,
          matches: (result.matches || []).slice(0, 4),
        });
      }
    }
    keptByShard.set(shardName, kept);
    fs.writeFileSync(shardPath, JSON.stringify(kept), 'utf8');
  }

  const remainingShards = shardNames.filter((name) => (keptByShard.get(name) || []).length > 0);
  for (const shardName of shardNames) {
    if (!remainingShards.includes(shardName)) {
      const shardPath = path.join(DATA_DIR, shardName);
      if (fs.existsSync(shardPath)) fs.unlinkSync(shardPath);
    }
  }

  const harvested = remainingShards.reduce(
    (sum, name) => sum + (keptByShard.get(name) || []).length,
    0,
  );

  const denylist = {
    updatedAt: new Date().toISOString(),
    ids: unique([
      ...COMPLIANCE_DENYLIST_IDS,
      ...(existingDenylist.ids || []),
      ...removed.map((item) => item.id),
    ]).sort(),
    imageUrls: unique([
      ...(existingDenylist.imageUrls || []),
      ...removed.map((item) => item.imageUrl),
    ]).sort(),
    promptHashes: unique([
      ...(existingDenylist.promptHashes || []),
      ...removed.map((item) => item.promptHash),
    ]).sort(),
  };
  fs.writeFileSync(DENYLIST_PATH, JSON.stringify(denylist, null, 2), 'utf8');

  const previousReport = readJson(REPORT_PATH, { removed: [] });
  const removedById = new Map();
  for (const item of previousReport.removed || []) {
    if (item?.id) removedById.set(item.id, item);
  }
  for (const item of removed) removedById.set(item.id, item);
  const cumulativeRemoved = [...removedById.values()].sort((a, b) =>
    String(a.id).localeCompare(String(b.id)),
  );

  const report = {
    generatedAt: denylist.updatedAt,
    scannedHarvested: harvested + removed.length,
    removedCount: cumulativeRemoved.length,
    remainingHarvested: harvested,
    removed: cumulativeRemoved,
    borderlineCount: borderline.length,
    borderlineSample: borderline.slice(0, 80),
  };
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

  const nextManifest = {
    ...manifest,
    generatedAt: denylist.updatedAt,
    totalCases: harvested,
    shards: remainingShards,
    categoryCounts,
    modelCounts,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2), 'utf8');

  console.log('=== NSFW CATALOG PURGE COMPLETE ===');
  console.log(`Removed: ${removed.length}`);
  console.log(`Remaining harvested: ${harvested}`);
  console.log(`Borderline kept for review: ${borderline.length}`);
  for (const item of removed) {
    console.log(`- ${item.id} [${item.reason}] ${item.titleEn}`);
  }
}

main();
