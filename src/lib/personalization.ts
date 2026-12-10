import type { NanoModel, PromptCase } from '../types/case';
import {
  CURATED_HERO_THEMES,
  isBlockbusterCandidate,
  type CuratedHeroTheme,
  type ResolvedThemeSlide,
} from './heroThemes';

export const PAVILION_ROTATION_SECONDS = 120; // 2-minute continuous exhibition rotation

export type PavilionThemeFilterId = 'all' | string;

export interface VisitorTasteProfile {
  visitorSeed: number;
  sessionIndex: number;
  categoryWeights: Record<number, number>;
  themeWeights: Record<string, number>;
  modelWeights: Partial<Record<NanoModel, number>>;
  recentCaseIds: string[];
}

export interface TasteSignal {
  categoryId?: number;
  themeId?: string;
  model?: NanoModel;
  caseId?: string;
  weight?: number;
}

const TASTE_STORAGE_KEY = 'nanobanana_taste_profile_v1';
const MAX_WEIGHT = 40;
const MAX_RECENT_IDS = 48;

/**
 * Fast, deterministic 32-bit seeded PRNG (Mulberry32).
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic string hash (FNV-1a 32-bit) for mixing IDs with visitor seeds.
 */
export function hashString32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Creates a fresh default VisitorTasteProfile using a caller-provided or random seed.
 */
export function createDefaultTasteProfile(seedOverride?: number): VisitorTasteProfile {
  let seed = seedOverride;
  if (seed === undefined) {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      seed = buf[0] || 1337;
    } else {
      seed = Math.floor(Math.random() * 0xffffffff) || 1337;
    }
  }
  return {
    visitorSeed: seed >>> 0,
    sessionIndex: 1,
    categoryWeights: {},
    themeWeights: {},
    modelWeights: {},
    recentCaseIds: [],
  };
}

/**
 * Loads the visitor's persistent taste profile from localStorage and advances sessionIndex
 * so each visitor gets a unique "千人千面" starting experience and fresh returns.
 */
export function loadOrCreateTasteProfile(): VisitorTasteProfile {
  if (typeof window === 'undefined') {
    return createDefaultTasteProfile(20261210);
  }
  try {
    const raw = window.localStorage.getItem(TASTE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VisitorTasteProfile>;
      if (typeof parsed.visitorSeed === 'number' && Number.isFinite(parsed.visitorSeed)) {
        const next: VisitorTasteProfile = {
          visitorSeed: parsed.visitorSeed >>> 0,
          sessionIndex: (typeof parsed.sessionIndex === 'number' ? parsed.sessionIndex : 0) + 1,
          categoryWeights: parsed.categoryWeights || {},
          themeWeights: parsed.themeWeights || {},
          modelWeights: parsed.modelWeights || {},
          recentCaseIds: Array.isArray(parsed.recentCaseIds)
            ? parsed.recentCaseIds.slice(0, MAX_RECENT_IDS)
            : [],
        };
        window.localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(next));
        return next;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  const fresh = createDefaultTasteProfile();
  try {
    window.localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore storage write errors
  }
  return fresh;
}

export function saveTasteProfile(profile: VisitorTasteProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Pure reducer that updates visitor affinity weights from clicks, prompt inspections, copies & saves.
 */
export function recordTasteSignal(
  profile: VisitorTasteProfile,
  signal: TasteSignal,
): VisitorTasteProfile {
  const delta = Math.max(1, Math.min(10, signal.weight ?? 3));
  const nextCat = { ...profile.categoryWeights };
  const nextTheme = { ...profile.themeWeights };
  const nextModel = { ...profile.modelWeights };
  let nextRecent = profile.recentCaseIds;

  if (typeof signal.categoryId === 'number') {
    nextCat[signal.categoryId] = Math.min(MAX_WEIGHT, (nextCat[signal.categoryId] || 0) + delta);
  }
  if (signal.themeId) {
    nextTheme[signal.themeId] = Math.min(MAX_WEIGHT, (nextTheme[signal.themeId] || 0) + delta);
  }
  if (signal.model) {
    nextModel[signal.model] = Math.min(MAX_WEIGHT, (nextModel[signal.model] || 0) + delta);
  }
  if (signal.caseId) {
    nextRecent = [
      signal.caseId,
      ...profile.recentCaseIds.filter((id) => id !== signal.caseId),
    ].slice(0, MAX_RECENT_IDS);
  }

  return {
    ...profile,
    categoryWeights: nextCat,
    themeWeights: nextTheme,
    modelWeights: nextModel,
    recentCaseIds: nextRecent,
  };
}

/**
 * Ranks curated themes uniquely per visitor ("千人千面"):
 * Combines explicit visitor affinity weights with a deterministic per-visitor + wave hash jitter
 * so different visitors see distinct leading themes while every theme remains accessible.
 */
export function rankThemesForVisitor(
  themes: CuratedHeroTheme[],
  profile: VisitorTasteProfile,
  waveIndex = 0,
): CuratedHeroTheme[] {
  const scored = themes.map((theme) => {
    const themeAffinity = profile.themeWeights[theme.id] || 0;
    const catAffinity =
      theme.categoryId !== undefined ? profile.categoryWeights[theme.categoryId] || 0 : 0;
    const modelAffinity = theme.modelFilter ? profile.modelWeights[theme.modelFilter] || 0 : 0;

    // Seeded per-visitor deterministic ordering jitter (0..18) so even first-time visitors diverge cleanly
    const rng = createSeededRng(
      (profile.visitorSeed ^
        hashString32(theme.id) ^
        Math.imul(profile.sessionIndex + waveIndex * 7 + 1, 2654435761)) >>>
        0,
    );
    const visitorJitter = rng() * 18;

    const totalScore = themeAffinity * 2.4 + catAffinity * 1.8 + modelAffinity * 1.4 + visitorJitter;
    return { theme, totalScore };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore);
  return scored.map((entry, idx) => ({
    ...entry.theme,
    orderLabel: String(idx + 1).padStart(2, '0'),
  }));
}

/**
 * Builds personalized, wave-rotating hero slides across all curated themes.
 * - Wave 0 honors visitor seed + affinity while preserving studio-grade visual quality.
 * - Each subsequent waveIndex (1, 2, 3...) rotates fresh unseen high-res artworks into every theme
 *   so the homepage filmstrip and hero stage stay continuously alive.
 */
export function buildPersonalizedThemeSlides(
  themes: CuratedHeroTheme[],
  cases: PromptCase[],
  profile: VisitorTasteProfile,
  waveIndex = 0,
  artworksPerTheme = 4,
): ResolvedThemeSlide[] {
  const orderedThemes = rankThemesForVisitor(themes, profile, waveIndex);
  const realImageCases = cases.filter((c) => Boolean(c.imageUrl));
  const editorialCases = realImageCases.filter(isBlockbusterCandidate);
  const primaryPool =
    editorialCases.length >= artworksPerTheme * 2
      ? editorialCases
      : realImageCases.length >= artworksPerTheme
        ? realImageCases
        : cases;

  const recentSet = new Set(profile.recentCaseIds);
  const byId = new Map(cases.map((c) => [c.id, c]));

  const scoreForWave = (item: PromptCase, themeSeed: number): number => {
    const h = hashString32(`${item.id}:${profile.visitorSeed}:${waveIndex}:${themeSeed}`);
    const jitter = (h % 10000) / 10000; // [0, 1)
    const localBonus = item.imageUrl?.startsWith('/images/')
      ? waveIndex === 0
        ? 45
        : 12
      : 0;
    const catAffinity = (profile.categoryWeights[item.categoryId] || 0) * 1.1;
    const modelAffinity = (profile.modelWeights[item.model] || 0) * 0.9;
    const qualityNorm = (item.qualityScore || 85) * 0.35;
    const noveltyPenalty = recentSet.has(item.id) ? -14 : 0;
    // Large wave jitter (0..42) guarantees genuinely fresh artwork mixes per visitor & per wave
    return localBonus + catAffinity + modelAffinity + qualityNorm + noveltyPenalty + jitter * 42;
  };

  const globallyUsedIds = new Set<string>();
  const globallyUsedImages = new Set<string>();

  const claim = (item: PromptCase, bucket: PromptCase[]) => {
    globallyUsedIds.add(item.id);
    if (item.imageUrl) globallyUsedImages.add(item.imageUrl);
    bucket.push(item);
  };

  const takeUnique = (candidates: PromptCase[], bucket: PromptCase[], limit: number) => {
    for (const item of candidates) {
      if (bucket.length >= limit) break;
      if (globallyUsedIds.has(item.id)) continue;
      if (item.imageUrl && globallyUsedImages.has(item.imageUrl)) continue;
      claim(item, bucket);
    }
  };

  return orderedThemes.map((theme, themeIdx) => {
    const themeSeed = hashString32(theme.id) ^ ((themeIdx + 1) * 97);
    const picked: PromptCase[] = [];

    // On wave 0 only, include the curated studio flagship lead at a visitor-varied position
    // (or skip on later waves so fresh artworks take center stage)
    if (waveIndex % 3 === 0 && theme.leadCaseId) {
      const lead = byId.get(theme.leadCaseId);
      if (
        lead &&
        lead.imageUrl &&
        !globallyUsedIds.has(lead.id) &&
        !globallyUsedImages.has(lead.imageUrl)
      ) {
        claim(lead, picked);
      }
    }

    const themeCandidates = primaryPool
      .filter((c) => {
        if (theme.modelFilter) return c.model === theme.modelFilter;
        if (theme.categoryId !== undefined) return c.categoryId === theme.categoryId;
        return true;
      })
      .sort((a, b) => scoreForWave(b, themeSeed) - scoreForWave(a, themeSeed));

    // Rotate starting offset by waveIndex so every wave surfaces a fresh batch even within small pools
    const strideOffset =
      themeCandidates.length > artworksPerTheme
        ? (waveIndex * artworksPerTheme) % themeCandidates.length
        : 0;
    const rotatedCandidates =
      strideOffset > 0
        ? [
            ...themeCandidates.slice(strideOffset),
            ...themeCandidates.slice(0, strideOffset),
          ]
        : themeCandidates;

    takeUnique(rotatedCandidates, picked, artworksPerTheme);

    if (picked.length < artworksPerTheme) {
      const fallback = [...primaryPool].sort(
        (a, b) => scoreForWave(b, themeSeed + 17) - scoreForWave(a, themeSeed + 17),
      );
      takeUnique(fallback, picked, artworksPerTheme);
    }

    if (picked.length === 0 && cases.length > 0) {
      picked.push(...cases.slice(0, artworksPerTheme));
    }

    // Rotate the 4 filmstrip positions per visitorSeed + waveIndex so even frame 0 varies per visitor
    if (picked.length > 1) {
      const shift = (profile.visitorSeed + waveIndex + themeIdx) % picked.length;
      if (shift > 0) {
        const reordered = [...picked.slice(shift), ...picked.slice(0, shift)];
        return { theme, artworks: reordered };
      }
    }

    return { theme, artworks: picked };
  });
}

/**
 * Selects 6 unique, visually strong artworks for the 3D Architectural Pavilion's 6 monoliths
 * for a given theme filter ('all' or any curated theme ID) and 2-minute rotation waveIndex.
 */
export function selectPavilionWaveCases(
  allCases: PromptCase[],
  themeFilter: PavilionThemeFilterId,
  profile: VisitorTasteProfile,
  waveIndex = 0,
  limit = 6,
): PromptCase[] {
  const published = allCases.filter((c) => c.status === 'published');
  const pool = published.length > 0 ? published : allCases;
  const byId = new Map(pool.map((c) => [c.id, c]));

  const picked: PromptCase[] = [];
  const usedIds = new Set<string>();
  const usedImages = new Set<string>();

  const claim = (item: PromptCase) => {
    usedIds.add(item.id);
    if (item.imageUrl) usedImages.add(item.imageUrl);
    picked.push(item);
  };

  if (themeFilter === 'all') {
    const orderedThemes = rankThemesForVisitor(CURATED_HERO_THEMES, profile, waveIndex);
    // On Wave 0, lead with our guaranteed crisp local studio artworks rotated by visitorSeed;
    // on Waves >= 1, continuously pull fresh high-res artworks across all 6 themes!
    if (waveIndex === 0) {
      for (const theme of orderedThemes) {
        if (picked.length >= limit) break;
        if (theme.leadCaseId) {
          const lead = byId.get(theme.leadCaseId);
          if (lead && !usedIds.has(lead.id)) {
            claim(lead);
          }
        }
      }
    } else {
      const slides = buildPersonalizedThemeSlides(
        CURATED_HERO_THEMES,
        pool,
        profile,
        waveIndex,
        2,
      );
      for (const slide of slides) {
        if (picked.length >= limit) break;
        const candidate = slide.artworks.find(
          (a) => !usedIds.has(a.id) && (!a.imageUrl || !usedImages.has(a.imageUrl)),
        );
        if (candidate) claim(candidate);
      }
    }
  } else {
    const targetTheme = CURATED_HERO_THEMES.find((t) => t.id === themeFilter);
    const matching = pool
      .filter((c) => {
        if (!targetTheme) return true;
        if (targetTheme.modelFilter) return c.model === targetTheme.modelFilter;
        if (targetTheme.categoryId !== undefined) return c.categoryId === targetTheme.categoryId;
        return true;
      })
      .filter((c) => Boolean(c.imageUrl) && isBlockbusterCandidate(c));

    const themeSeed = hashString32(`${themeFilter}:${profile.visitorSeed}:${waveIndex}`);
    const ranked = [...matching].sort((a, b) => {
      const aLocal = a.imageUrl?.startsWith('/images/') && waveIndex === 0 ? 50 : 0;
      const bLocal = b.imageUrl?.startsWith('/images/') && waveIndex === 0 ? 50 : 0;
      const aScore = aLocal + (hashString32(`${a.id}:${themeSeed}`) % 1000) / 20 + a.qualityScore * 0.25;
      const bScore = bLocal + (hashString32(`${b.id}:${themeSeed}`) % 1000) / 20 + b.qualityScore * 0.25;
      return bScore - aScore;
    });

    const offset = ranked.length > limit ? (waveIndex * limit) % ranked.length : 0;
    const rotated = offset > 0 ? [...ranked.slice(offset), ...ranked.slice(0, offset)] : ranked;
    for (const item of rotated) {
      if (picked.length >= limit) break;
      if (usedIds.has(item.id)) continue;
      if (item.imageUrl && usedImages.has(item.imageUrl)) continue;
      claim(item);
    }
  }

  // Safety backfill if pool is smaller than limit
  if (picked.length < limit) {
    const backfillSeed = hashString32(`backfill:${profile.visitorSeed}:${waveIndex}:${themeFilter}`);
    const remaining = [...pool]
      .filter((c) => !usedIds.has(c.id))
      .sort((a, b) => {
        const aImg = a.imageUrl ? 30 : 0;
        const bImg = b.imageUrl ? 30 : 0;
        const aH = (hashString32(`${a.id}:${backfillSeed}`) % 1000) / 25;
        const bH = (hashString32(`${b.id}:${backfillSeed}`) % 1000) / 25;
        return bImg + bH - (aImg + aH);
      });
    for (const item of remaining) {
      if (picked.length >= limit) break;
      claim(item);
    }
  }

  return picked;
}

/**
 * Formats remaining countdown seconds as crisp MM:SS tabular typography (e.g. 120 -> "02:00").
 */
export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
