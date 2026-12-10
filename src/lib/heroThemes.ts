import type { NanoModel, PromptCase } from '../types/case';

export interface CuratedHeroTheme {
  id: string;
  orderLabel: string;
  titleZh: string;
  titleEn: string;
  subtitleZh: string;
  subtitleEn: string;
  categorySlug: string | null;
  categoryId?: number;
  modelFilter?: NanoModel;
  leadCaseId?: string;
}

export interface ResolvedThemeSlide {
  theme: CuratedHeroTheme;
  artworks: PromptCase[]; // Up to 4 unique high-res artworks: [primary, companion1, companion2, companion3]
}

export const CURATED_HERO_THEMES: CuratedHeroTheme[] = [
  {
    id: 'nb3-flagship',
    orderLabel: '01',
    titleZh: 'Nano Banana 3 旗舰新作',
    titleEn: 'Nano Banana 3 Flagship',
    subtitleZh: '首发 4K 超清大片、原生图文排版与一线创作者实测精选',
    subtitleEn: 'Verified 4K flagship drops, native typography & studio prompts',
    categorySlug: null,
    modelFilter: 'nano-banana-3',
    leadCaseId: 'nb-2026-004',
  },
  {
    id: 'product-ecommerce',
    orderLabel: '02',
    titleZh: '商业静物与电商大片',
    titleEn: 'Commercial Product Studio',
    subtitleZh: '高转化棚拍光影、奢品包装样机与广告级布光提示词',
    subtitleEn: 'High-conversion packshots, luxury lighting & e-commerce hero scenes',
    categorySlug: 'product-ecommerce',
    categoryId: 2,
    leadCaseId: 'nb-2026-002',
  },
  {
    id: 'posters-layout',
    orderLabel: '03',
    titleZh: '瑞士海报与精准排版',
    titleEn: 'Editorial Posters & Type',
    subtitleZh: '原生零乱码双语图文版式、杂志封面与信息图设计',
    subtitleEn: 'Native typography posters, magazine covers & structured infographics',
    categorySlug: 'posters-layout',
    categoryId: 3,
    leadCaseId: 'nb-2026-003',
  },
  {
    id: '3d-rendering',
    orderLabel: '04',
    titleZh: '等轴测 3D 与建筑渲染',
    titleEn: 'Architectural 3D & Dioramas',
    subtitleZh: '建筑级光影、剖面微缩世界与 Octane PBR 材质渲染',
    subtitleEn: 'Architectural renders, cutaway miniatures & stylized PBR materials',
    categorySlug: '3d-rendering',
    categoryId: 7,
    leadCaseId: 'nb-2026-005',
  },
  {
    id: 'portraits-selfies',
    orderLabel: '05',
    titleZh: '35mm 电影质感人像',
    titleEn: 'Cinematic 35mm Portraits',
    subtitleZh: 'Kodak Portra 胶片色彩、影棚人像与纪实街拍美学',
    subtitleEn: 'Analog film portraiture, editorial fashion & natural light studies',
    categorySlug: 'portraits-selfies',
    categoryId: 1,
    leadCaseId: 'nb-2026-001',
  },
  {
    id: 'scifi-fantasy',
    orderLabel: '06',
    titleZh: '赛博科幻与异星概念',
    titleEn: 'Sci-Fi & Orbital Worlds',
    subtitleZh: '未来城市建筑、太空生态穹顶与电影级概念大片',
    subtitleEn: 'Futuristic architecture, orbital habitats & cinematic concept plates',
    categorySlug: 'scifi-fantasy',
    categoryId: 12,
    leadCaseId: 'nb-2026-006',
  },
];

// Exclude technical screenshots, spreadsheets, pixel sprite grids, and benchmark comparison sheets from hero blockbuster slots
const NON_BLOCKBUSTER_RE =
  /\b(screenshot|spreadsheet|excel|valuation|dcf|benchmark|compare|comparison|sprite|spectrogram|grid of|wireframe|flowchart|cheat sheet|terminal|dashboard|ui mockup|invoice|receipt|tweet|twitter|resume|slide deck|whiteboard)\b|评测|对比|比较|屏幕|表格|声谱|精灵帧|像素|拆层|对照|界面截图|文档设计|UI与界面|UI 与界面|网页截图|财务|估值|报表|流程图|白底图/i;

export function isBlockbusterCandidate(item: PromptCase): boolean {
  if (!item.imageUrl) return false;
  if (item.imageUrl.startsWith('/images/')) return true;
  if (/^https?:\/\/pbs\.twimg\.com\//i.test(item.imageUrl)) return false;
  const text = `${item.titleZh} ${item.titleEn} ${item.promptText.slice(0, 260)}`;
  return !NON_BLOCKBUSTER_RE.test(text);
}

/**
 * Circular index helper for carousel navigation (next / prev).
 */
export function getNextSlideIndex(current: number, total: number, delta: number): number {
  if (total <= 0) return 0;
  return (((current + delta) % total) + total) % total;
}

/**
 * Deterministically assigns up to `artworksPerTheme` (default 4) unique, visually strong
 * artworks to each curated hero theme without repeating image URLs or case IDs across slides.
 */
export function buildThemeSlides(
  themes: CuratedHeroTheme[],
  cases: PromptCase[],
  artworksPerTheme = 4,
): ResolvedThemeSlide[] {
  const realImageCases = cases.filter((c) => Boolean(c.imageUrl));
  const editorialCases = realImageCases.filter(isBlockbusterCandidate);
  const primaryPool =
    editorialCases.length >= artworksPerTheme
      ? editorialCases
      : realImageCases.length >= artworksPerTheme
        ? realImageCases
        : cases;

  const scoreItem = (item: PromptCase): number => {
    const localBoost = item.imageUrl?.startsWith('/images/') ? 200000 : 0;
    const nb3Boost = item.model === 'nano-banana-3' ? 25000 : 0;
    return localBoost + nb3Boost + item.qualityScore * 1000 + item.views;
  };

  const rankedPrimary = [...primaryPool].sort((a, b) => scoreItem(b) - scoreItem(a));
  const rankedFallback = [...realImageCases].sort((a, b) => scoreItem(b) - scoreItem(a));
  const byId = new Map(cases.map((c) => [c.id, c]));

  // Reserve explicit leadCaseIds so earlier themes never steal another theme's flagship cover
  const reservedLeadIds = new Set(
    themes.map((t) => t.leadCaseId).filter((id): id is string => Boolean(id)),
  );

  const globallyUsedIds = new Set<string>();
  const globallyUsedImages = new Set<string>();

  const claimItem = (item: PromptCase, target: PromptCase[]) => {
    globallyUsedIds.add(item.id);
    if (item.imageUrl) globallyUsedImages.add(item.imageUrl);
    target.push(item);
  };

  const takeUnique = (
    candidates: PromptCase[],
    target: PromptCase[],
    limit: number,
    allowReserved = false,
  ) => {
    for (const item of candidates) {
      if (target.length >= limit) break;
      if (globallyUsedIds.has(item.id)) continue;
      if (!allowReserved && reservedLeadIds.has(item.id)) continue;
      if (item.imageUrl && globallyUsedImages.has(item.imageUrl)) continue;
      claimItem(item, target);
    }
  };

  return themes.map((theme) => {
    const picked: PromptCase[] = [];

    // Pass 0: Claim this theme's curated studio flagship cover first if present
    if (theme.leadCaseId) {
      const lead = byId.get(theme.leadCaseId);
      if (
        lead &&
        lead.imageUrl &&
        !globallyUsedIds.has(lead.id) &&
        !globallyUsedImages.has(lead.imageUrl)
      ) {
        claimItem(lead, picked);
      }
    }

    if (theme.modelFilter) {
      // Pass 1: exact model match with diverse categories
      const modelMatches = rankedPrimary.filter((c) => c.model === theme.modelFilter);
      const seenCats = new Set<number>(picked.map((p) => p.categoryId));
      const diverseModelMatches: PromptCase[] = [];
      for (const item of modelMatches) {
        if (!seenCats.has(item.categoryId)) {
          seenCats.add(item.categoryId);
          diverseModelMatches.push(item);
        }
      }
      takeUnique(diverseModelMatches, picked, artworksPerTheme);
      takeUnique(modelMatches, picked, artworksPerTheme);
    } else if (theme.categoryId !== undefined) {
      // Pass 1: exact category match
      const catMatches = rankedPrimary.filter((c) => c.categoryId === theme.categoryId);
      takeUnique(catMatches, picked, artworksPerTheme);
    }

    // Fallback pass: fill any remaining slots from unused editorial pool, then full real-image pool
    takeUnique(rankedPrimary, picked, artworksPerTheme);
    takeUnique(rankedFallback, picked, artworksPerTheme, true);

    // Final safety fallback for tiny test fixtures: allow reuse within slide if pool < total needed
    if (picked.length === 0 && cases.length > 0) {
      picked.push(...cases.slice(0, artworksPerTheme));
    }

    return {
      theme,
      artworks: picked,
    };
  });
}
