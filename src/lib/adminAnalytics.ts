import type { NanoModel, PromptCase, ResolutionTier, SyncRun } from '../types/case';

export interface DistributionSlice {
  key: string;
  label: string;
  count: number;
  sharePct: number;
}

export interface SyncThroughputPoint {
  runId: string;
  shortLabel: string;
  accepted: number;
  duplicates: number;
  filtered: number;
  successRate: number;
}

export interface AdminAnalyticsSummary {
  totalCases: number;
  publishedCases: number;
  totalViews: number;
  totalCopies: number;
  copyConversionPct: number;
  avgQualityScore: number;
  c2paVerifiedCount: number;
  c2paCoveragePct: number;
  modelBreakdown: DistributionSlice[];
  resolutionBreakdown: DistributionSlice[];
  aspectBreakdown: DistributionSlice[];
  languageBreakdown: DistributionSlice[];
  topPrompts: PromptCase[];
  syncSeries: SyncThroughputPoint[];
}

const MODEL_LABELS: Record<NanoModel, string> = {
  'nano-banana-3': 'Nano Banana 3',
  'nano-banana-pro': 'Nano Banana Pro',
  'nano-banana-2.1': 'Nano Banana 2.1',
  unknown: 'Other',
};

function toSlices(
  counts: Map<string, number>,
  total: number,
  labelResolver: (key: string) => string,
): DistributionSlice[] {
  const safeTotal = Math.max(1, total);
  return Array.from(counts.entries())
    .map(([key, count]) => ({
      key,
      label: labelResolver(key),
      count,
      sharePct: Math.round((count / safeTotal) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Pure operational analytics computation for the BananaGallery.art Admin Console.
 * Runs in O(N) single pass over 15,000+ cases so dashboard charts stay instant.
 */
export function computeAdminAnalytics(
  cases: PromptCase[],
  syncRuns: SyncRun[],
): AdminAnalyticsSummary {
  const modelCounts = new Map<string, number>();
  const resCounts = new Map<string, number>();
  const aspectCounts = new Map<string, number>();
  const langCounts = new Map<string, number>();

  let publishedCases = 0;
  let totalViews = 0;
  let totalCopies = 0;
  let qualitySum = 0;
  let c2paVerifiedCount = 0;

  // Keep a small top-8 leaderboard without sorting the entire 15,000 array twice
  const topPrompts: PromptCase[] = [];
  const scoreOf = (c: PromptCase) => c.copies * 5 + c.views;

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    if (c.status === 'published') publishedCases += 1;
    totalViews += c.views;
    totalCopies += c.copies;
    qualitySum += c.qualityScore;
    if (c.hasC2pa) c2paVerifiedCount += 1;

    modelCounts.set(c.model, (modelCounts.get(c.model) || 0) + 1);
    resCounts.set(c.resolution, (resCounts.get(c.resolution) || 0) + 1);
    aspectCounts.set(c.aspectRatio, (aspectCounts.get(c.aspectRatio) || 0) + 1);
    langCounts.set(c.promptLang, (langCounts.get(c.promptLang) || 0) + 1);

    if (c.status === 'published') {
      const s = scoreOf(c);
      if (topPrompts.length < 8) {
        topPrompts.push(c);
        topPrompts.sort((a, b) => scoreOf(b) - scoreOf(a));
      } else if (s > scoreOf(topPrompts[topPrompts.length - 1])) {
        topPrompts[topPrompts.length - 1] = c;
        topPrompts.sort((a, b) => scoreOf(b) - scoreOf(a));
      }
    }
  }

  const total = cases.length;
  const copyConversionPct =
    totalViews > 0 ? Math.round((totalCopies / totalViews) * 1000) / 10 : 0;
  const avgQualityScore = total > 0 ? Math.round((qualitySum / total) * 10) / 10 : 0;
  const c2paCoveragePct =
    total > 0 ? Math.round((c2paVerifiedCount / total) * 1000) / 10 : 0;

  const langLabels: Record<string, string> = {
    en: 'English',
    zh: 'Chinese (ZH)',
    mixed: 'Bilingual (ZH/EN)',
  };

  const syncSeries: SyncThroughputPoint[] = syncRuns
    .slice(0, 8)
    .reverse()
    .map((r) => ({
      runId: r.id,
      shortLabel: r.startedAt.slice(5, 16).replace('T', ' '),
      accepted: r.casesNew + r.casesVariant,
      duplicates: r.casesDup,
      filtered: r.casesFiltered,
      successRate: r.successRate,
    }));

  return {
    totalCases: total,
    publishedCases,
    totalViews,
    totalCopies,
    copyConversionPct,
    avgQualityScore,
    c2paVerifiedCount,
    c2paCoveragePct,
    modelBreakdown: toSlices(
      modelCounts,
      total,
      (k) => MODEL_LABELS[k as NanoModel] || k,
    ),
    resolutionBreakdown: toSlices(
      resCounts,
      total,
      (k) => k as ResolutionTier,
    ),
    aspectBreakdown: toSlices(aspectCounts, total, (k) => k),
    languageBreakdown: toSlices(langCounts, total, (k) => langLabels[k] || k),
    topPrompts,
    syncSeries,
  };
}
