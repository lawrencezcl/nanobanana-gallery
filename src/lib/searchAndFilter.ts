import type { Category, FilterState, PromptCase, SyncRun } from '../types/case';
import { hammingDistanceHex } from './dedup';
import { classifyPromptContent } from './promptContent';

/**
 * Deterministic pseudo-random score for reproducible "Random Inspiration" sorting.
 */
function seededHash(str: string, seed: number): number {
  let h = seed ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Filters and sorts published cases across full-text query, category, model, aspect ratio, resolution, content type, and tags.
 */
export function filterAndSortCases(
  cases: PromptCase[],
  filters: FilterState,
  categories: Category[],
  includeNonPublished = false,
): PromptCase[] {
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const targetCategoryId = filters.categorySlug
    ? categoryBySlug.get(filters.categorySlug) ?? null
    : null;

  const queryTerms = filters.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const targetContentType =
    filters.contentType && filters.contentType !== 'all' ? filters.contentType : null;

  const filtered = cases.filter((item) => {
    if (!includeNonPublished && item.status !== 'published') return false;

    if (targetCategoryId !== null && item.categoryId !== targetCategoryId) {
      return false;
    }

    if (filters.models.length > 0 && !filters.models.includes(item.model)) {
      return false;
    }

    if (
      filters.aspectRatios.length > 0 &&
      !filters.aspectRatios.includes(item.aspectRatio)
    ) {
      return false;
    }

    if (
      filters.resolutions.length > 0 &&
      !filters.resolutions.includes(item.resolution)
    ) {
      return false;
    }

    if (targetContentType) {
      const detected = item.contentType ?? classifyPromptContent(item.promptText).contentType;
      if (detected !== targetContentType) return false;
    }

    if (filters.styleTags.length > 0) {
      const lowerTags = new Set(item.styleTags.map((t) => t.toLowerCase()));
      const hasAllTags = filters.styleTags.every((t) =>
        lowerTags.has(t.toLowerCase()),
      );
      if (!hasAllTags) return false;
    }

    if (queryTerms.length > 0) {
      const cat = categoryById.get(item.categoryId);
      const haystack = `${item.titleZh} ${item.titleEn} ${item.promptText} ${item.promptZhSummary || ''} ${item.styleTags.join(' ')} ${item.model} ${item.source.author} ${item.source.siteName} ${cat?.nameZh || ''} ${cat?.nameEn || ''}`.toLowerCase();

      const matchesAll = queryTerms.every((term) => haystack.includes(term));
      if (!matchesAll) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  if (filters.sort === 'popular') {
    sorted.sort((a, b) => b.views + b.copies * 3 - (a.views + a.copies * 3));
  } else if (filters.sort === 'random') {
    const seed = filters.randomSeed ?? 42;
    sorted.sort((a, b) => seededHash(a.id, seed) - seededHash(b.id, seed));
  } else {
    sorted.sort((a, b) => {
      if (a.publishedAt === b.publishedAt) return 0;
      return b.publishedAt > a.publishedAt ? 1 : -1;
    });
  }

  return sorted;
}

/**
 * Recommends similar cases combining same category, shared style tags, model match, and pHash proximity.
 */
export function findSimilarCases(
  target: PromptCase,
  allCases: PromptCase[],
  limit = 4,
): PromptCase[] {
  const targetTags = new Set(target.styleTags.map((t) => t.toLowerCase()));

  // For large 10,000+ catalogs, prioritize same-category pool first to keep modal open < 2ms
  let pool: PromptCase[] = [];
  if (allCases.length > 400) {
    for (let i = 0; i < allCases.length && pool.length < 300; i++) {
      const c = allCases[i];
      if (c.id !== target.id && c.status === 'published' && c.categoryId === target.categoryId) {
        pool.push(c);
      }
    }
    if (pool.length < limit) {
      for (let i = 0; i < allCases.length && pool.length < 100; i++) {
        const c = allCases[i];
        if (c.id !== target.id && c.status === 'published' && c.categoryId !== target.categoryId) {
          pool.push(c);
        }
      }
    }
  } else {
    pool = allCases.filter((c) => c.id !== target.id && c.status === 'published');
  }

  return pool
    .map((candidate) => {
      let score = 0;
      if (candidate.categoryId === target.categoryId) score += 40;
      if (candidate.model === target.model) score += 10;

      for (const tag of candidate.styleTags) {
        if (targetTags.has(tag.toLowerCase())) score += 15;
      }

      const dist = hammingDistanceHex(target.phash, candidate.phash);
      // Closer pHash yields up to 30 extra points
      score += Math.max(0, 30 - Math.round(dist * 0.6));

      return { candidate, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

export interface CategoryDistributionRow {
  category: Category;
  count: number;
  actualShare: number;
  expectedShare: number;
  overweight: boolean; // > 40% triggers throttling alert per Spec §1.4 & §3.2
}

/**
 * Calculates per-category case count and percentage balance across all 12 categories.
 */
export function computeCategoryDistribution(
  cases: PromptCase[],
  categories: Category[],
): CategoryDistributionRow[] {
  const published = cases.filter((c) => c.status === 'published');
  const total = published.length;
  const counts = new Map<number, number>();

  for (const item of published) {
    counts.set(item.categoryId, (counts.get(item.categoryId) || 0) + 1);
  }

  return categories.map((category) => {
    const count = counts.get(category.id) || 0;
    const actualShare = total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0;
    return {
      category,
      count,
      actualShare,
      expectedShare: category.expectedShare,
      overweight: actualShare > 40,
    };
  });
}

export interface LibraryMetrics {
  publishedCount: number;
  pendingCount: number;
  archivedCount: number;
  promptCoveragePct: number;
  duplicateRatePct: number;
  avgSyncSuccessPct: number;
  totalCollectedRuns: number;
}

export function computeLibraryMetrics(
  cases: PromptCase[],
  syncRuns: SyncRun[],
): LibraryMetrics {
  const published = cases.filter((c) => c.status === 'published');
  const pending = cases.filter((c) => c.status === 'pending');
  const archived = cases.filter((c) => c.status === 'archived');

  const withPrompt = published.filter((c) => c.promptText.trim().length > 0).length;
  const promptCoveragePct =
    published.length > 0 ? Number(((withPrompt / published.length) * 100).toFixed(1)) : 100;

  const totalFetched = syncRuns.reduce(
    (sum, r) => sum + r.casesNew + r.casesVariant + r.casesDup,
    0,
  );
  const totalDup = syncRuns.reduce((sum, r) => sum + r.casesDup, 0);
  const duplicateRatePct =
    totalFetched > 0 ? Number(((totalDup / totalFetched) * 100).toFixed(1)) : 0;

  const avgSyncSuccessPct =
    syncRuns.length > 0
      ? Number(
          (
            syncRuns.reduce((sum, r) => sum + r.successRate, 0) / syncRuns.length
          ).toFixed(1),
        )
      : 100;

  return {
    publishedCount: published.length,
    pendingCount: pending.length,
    archivedCount: archived.length,
    promptCoveragePct,
    duplicateRatePct,
    avgSyncSuccessPct,
    totalCollectedRuns: syncRuns.length,
  };
}
