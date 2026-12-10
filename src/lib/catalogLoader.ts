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

export interface CatalogManifest {
  generatedAt: string;
  totalCases: number;
  shardSize: number;
  shards: string[];
  categoryCounts: Record<string, number>;
  modelCounts?: Record<string, number>;
  sources: SourceRunStat[];
  latestSyncRun?: SyncRun;
}

export function hydrateCompactCase(raw: CompactCase): PromptCase {
  const isoDate = raw.pub.includes('T') ? raw.pub : `${raw.pub}T08:00:00Z`;
  return {
    id: raw.id,
    titleZh: raw.tZh,
    titleEn: raw.tEn,
    imageUrl: raw.img,
    width: raw.w || 1024,
    height: raw.h || 1024,
    aspectRatio: raw.ar || '1:1',
    resolution: raw.res || '2K',
    phash: raw.ph || '0000000000000000',
    simhash: raw.sh,
    promptText: raw.p,
    promptZhSummary: raw.sum,
    promptLang: raw.lang || 'en',
    categoryId: raw.cat || 1,
    styleTags: Array.isArray(raw.tags) && raw.tags.length > 0 ? raw.tags : ['nano-banana'],
    model: raw.m || 'nano-banana-pro',
    source: {
      type: raw.st || 'github',
      siteName: raw.sn || 'GitHub',
      url: raw.su || 'https://github.com',
      author: raw.au || 'community',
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
    const res = await fetch('/data/catalog-manifest.json', { signal });
    if (!res.ok) return null;
    return (await res.json()) as CatalogManifest;
  } catch {
    return null;
  }
}

export async function fetchCatalogShard(
  shardName: string,
  signal?: AbortSignal,
): Promise<PromptCase[]> {
  try {
    const res = await fetch(`/data/${shardName}`, { signal });
    if (!res.ok) return [];
    const raw = (await res.json()) as CompactCase[];
    return Array.isArray(raw) ? raw.map(hydrateCompactCase) : [];
  } catch {
    return [];
  }
}
