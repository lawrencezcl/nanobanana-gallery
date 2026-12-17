import type {
  AspectRatio,
  NanoModel,
  PromptCase,
  ResolutionTier,
  SourceRunStat,
  SourceType,
  SyncRun,
} from '../types/case';

export interface CompactCase {
  id: string;
  tZh: string;
  tEn: string;
  img: string;
  w: number;
  h: number;
  ar: AspectRatio;
  res: ResolutionTier;
  ph: string;
  sh?: string;
  p: string;
  sum?: string;
  lang: 'zh' | 'en' | 'mixed';
  cat: number;
  tags: string[];
  m: NanoModel;
  st: SourceType;
  sn: string;
  su: string;
  au: string;
  q: number;
  c2pa: 0 | 1;
  v: number;
  cp: number;
  pub: string;
}

export interface CatalogMetrics {
  total_prompts: number;
  published_prompts: number;
  indexable_prompts: number;
  verified_detail_pages: number;
  suppressed_prompts: number;
  seed_prompts: number;
  harvested_prompts: number;
}

export interface CatalogManifest {
  generatedAt: string;
  catalogVersion?: string;
  totalCases: number;
  shardSize: number;
  shards: string[];
  categoryCounts: Record<string, number>;
  modelCounts?: Record<string, number>;
  metrics?: CatalogMetrics;
  contentTypeCounts?: {
    ready_prompt: number;
    template: number;
    structured_prompt: number;
  };
  reconciliationNote?: string;
  sources: SourceRunStat[];
  latestSyncRun?: SyncRun;
}

function normalizeText(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val && typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    if (typeof rec.name === 'string' && rec.name.trim()) return rec.name.trim();
    if (typeof rec.handle === 'string' && rec.handle.trim()) return rec.handle.trim();
    if (typeof rec.text === 'string' && rec.text.trim()) return rec.text.trim();
  }
  return fallback;
}

export function hydrateCompactCase(raw: CompactCase): PromptCase {
  const pubRaw = normalizeText(raw.pub, '2026-12-09');
  const isoDate = pubRaw.includes('T') ? pubRaw : `${pubRaw}T08:00:00Z`;
  return {
    id: normalizeText(raw.id, 'unknown-case'),
    titleZh: normalizeText(raw.tZh, '精选视觉提示词'),
    titleEn: normalizeText(raw.tEn, 'Curated Visual Prompt'),
    imageUrl: typeof raw.img === 'string' ? raw.img : '',
    width: raw.w || 1024,
    height: raw.h || 1024,
    aspectRatio: raw.ar || '1:1',
    resolution: raw.res || '2K',
    phash: normalizeText(raw.ph, '0000000000000000'),
    simhash: raw.sh ? normalizeText(raw.sh) : undefined,
    promptText: normalizeText(raw.p, ''),
    promptZhSummary: raw.sum ? normalizeText(raw.sum) : undefined,
    promptLang: raw.lang || 'en',
    categoryId: raw.cat || 1,
    styleTags:
      Array.isArray(raw.tags) && raw.tags.length > 0
        ? raw.tags.map((t) => normalizeText(t)).filter(Boolean)
        : ['nano-banana'],
    model: raw.m || 'nano-banana-pro',
    source: {
      type: raw.st || 'github',
      siteName: normalizeText(raw.sn, 'GitHub'),
      url: normalizeText(raw.su, 'https://github.com'),
      author: normalizeText(raw.au, 'community'),
      capturedAt: isoDate,
    },
    qualityScore: raw.q ?? 90,
    status: 'published',
    hasC2pa: raw.c2pa === 1,
    views: raw.v ?? 0,
    copies: raw.cp ?? 0,
    publishedAt: isoDate,
    createdAt: isoDate,
  };
}

export async function fetchCatalogManifest(signal?: AbortSignal): Promise<CatalogManifest | null> {
  try {
    const res = await fetch('/data/catalog-manifest.json', {
      cache: 'no-cache',
      signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as CatalogManifest;
  } catch {
    return null;
  }
}

export interface IdToShardIndex {
  v: number;
  shards: string[];
  r: [number, number, number][];
  o?: Record<string, number>;
}

export function resolveShardNameFromIndex(
  index: IdToShardIndex | null | undefined,
  id: string,
): string | null {
  if (!index || !id || !Array.isArray(index.shards)) return null;
  if (index.o && typeof index.o[id] === 'number') {
    return index.shards[index.o[id]] ?? null;
  }
  const m = /^gh-(\d{5,})$/.exec(id);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isSafeInteger(num) || String(num).padStart(5, '0') !== m[1]) {
    return null;
  }
  const ranges = index.r || [];
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const range = ranges[mid];
    if (num < range[0]) {
      hi = mid - 1;
    } else if (num > range[1]) {
      lo = mid + 1;
    } else {
      return index.shards[range[2]] ?? null;
    }
  }
  return null;
}

let cachedIdToShardIndexPromise: Promise<IdToShardIndex | null> | null = null;

export async function fetchIdToShardIndex(
  version?: string,
  signal?: AbortSignal,
): Promise<IdToShardIndex | null> {
  if (!cachedIdToShardIndexPromise) {
    const url = version
      ? `/data/id-to-shard.json?v=${encodeURIComponent(version)}`
      : '/data/id-to-shard.json';
    cachedIdToShardIndexPromise = fetch(url, { signal })
      .then((res) => (res.ok ? ((res.json()) as Promise<IdToShardIndex>) : null))
      .catch(() => {
        cachedIdToShardIndexPromise = null;
        return null;
      });
  }
  return cachedIdToShardIndexPromise;
}

export async function fetchCatalogShard(
  shardName: string,
  signal?: AbortSignal,
  version?: string,
): Promise<PromptCase[]> {
  try {
    const url = version
      ? `/data/${shardName}?v=${encodeURIComponent(version)}`
      : `/data/${shardName}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const raw = (await res.json()) as CompactCase[];
    return Array.isArray(raw) ? raw.map(hydrateCompactCase) : [];
  } catch {
    return [];
  }
}

export async function fetchPromptShardById(
  id: string,
  version?: string,
  signal?: AbortSignal,
): Promise<{ shardName: string | null; cases: PromptCase[] }> {
  const index = await fetchIdToShardIndex(version, signal);
  const shardName = resolveShardNameFromIndex(index, id);
  if (!shardName) return { shardName: null, cases: [] };
  const cases = await fetchCatalogShard(shardName, signal, version);
  return { shardName, cases };
}

