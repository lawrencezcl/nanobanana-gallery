#!/usr/bin/env node
/**
 * Build public video catalog JSON from the owner's manifests.
 * Does not download, copy, or rehost MP4 files.
 *
 * Usage:
 *   node scripts/prepare-video-catalog.mjs \
 *     --own /path/to/own_manifest_public.json \
 *     --external /path/to/external_videos.jsonl
 */

import fs from 'node:fs';
import path from 'node:path';
import { evaluateCatalogCompliance } from '../src/lib/nsfwCompliance.mjs';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data', 'videos');

const MINOR_SUBJECT_RE =
  /(?<!\d)(?:1[0-7]|[1-9])\s*(?:岁|years?\s*old|year-old)\b|(?:\b(?:toddler|infant|underage|preteen|schoolgirl|schoolboy)\b)|(?:幼女|萝莉|小学生|初中生|高中生|未成年|女童|男童)/i;
const SHAO_NV_RE = /少女/;
const ADULT_AGE_RE =
  /(?<!\d)(?:1[89]|[2-9]\d)\s*(?:岁|years?\s*old|year-old)\b|成年|\badult\b/i;

function argValue(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

function isMinorCoded(title, prompt) {
  const blob = `${title || ''}\n${prompt || ''}`;
  if (MINOR_SUBJECT_RE.test(blob)) return true;
  if (SHAO_NV_RE.test(blob) && !ADULT_AGE_RE.test(blob)) return true;
  return false;
}

function isPublishable(record) {
  if (isMinorCoded(record.title, record.prompt)) return false;
  return !evaluateCatalogCompliance({
    id: record.id,
    title: record.title,
    prompt: record.prompt,
    sourceUrl: record.source_url,
  }).blocked;
}

function ownVideoSrc(filename) {
  const safe = String(filename || '').replace(/^.*[\\/]/, '').trim();
  return `/videos/own/${encodeURIComponent(safe)}`;
}

function readJsonl(filePath) {
  return fs
    .readFileSync(filePath, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

const ownPath = argValue('--own', '');
const externalPath = argValue('--external', '');
if (!ownPath || !externalPath) {
  console.error('Usage: node scripts/prepare-video-catalog.mjs --own <manifest.json> --external <records.jsonl>');
  process.exit(1);
}

const ownRaw = JSON.parse(fs.readFileSync(ownPath, 'utf8'));
const externalRaw = readJsonl(externalPath);

const own = ownRaw
  .filter((record) => isPublishable(record) && String(record.sfw_status || '').startsWith('SFW'))
  .map((record) => ({
    id: record.id,
    series: record.series,
    title: record.title,
    filename: record.filename,
    bytes: record.bytes,
    width: record.width,
    height: record.height,
    duration: record.duration,
    prompt: record.prompt,
    sfw_status: record.sfw_status,
    sfw_note: record.sfw_note,
    videoSrc: ownVideoSrc(record.filename),
  }));

const withheld = [];
const external = [];
for (const record of externalRaw) {
  if (!isPublishable(record) || String(record.sfw_status || '') !== 'SFW') {
    withheld.push(record.id);
    continue;
  }
  const videoUrl =
    typeof record.video_url === 'string' && /^https:\/\/[^\s<>"]+$/i.test(record.video_url)
      ? record.video_url
      : null;
  external.push({
    id: record.id,
    title: record.title,
    source_url: record.source_url,
    video_url: videoUrl,
    source_name: record.source_name,
    model: record.model,
    prompt: record.prompt,
    is_beauty: Boolean(record.is_beauty),
    sfw_status: record.sfw_status,
    sfw_note: record.sfw_note,
  });
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'own.json'), JSON.stringify(own), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, 'external.json'), JSON.stringify(external), 'utf8');
fs.writeFileSync(
  path.join(OUT_DIR, 'manifest.json'),
  JSON.stringify(
    {
      ownCount: ownRaw.length,
      ownPublishedCount: own.length,
      externalSourceCount: externalRaw.length,
      externalPublishedCount: external.length,
      withheldExternalCount: withheld.length,
      ownVideoBasePath: '/videos/own',
      generatedAt: new Date().toISOString(),
    },
    null,
    2,
  ),
  'utf8',
);

console.log(
  JSON.stringify(
    {
      ownPublished: own.length,
      externalPublished: external.length,
      withheldExternal: withheld.length,
      withheldIds: withheld,
    },
    null,
    2,
  ),
);
