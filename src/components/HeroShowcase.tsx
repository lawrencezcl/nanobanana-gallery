import { useMemo } from 'react';
import { ArrowUpRight, Search, Sparkles } from 'lucide-react';
import type { Category, Language, PromptCase } from '../types/case';
import { formatReadablePromptPreview } from '../lib/promptPreview';
import { CaseArtwork } from './CaseArtwork';

interface HeroShowcaseProps {
  lang: Language;
  totalPublished: number;
  featuredCases: PromptCase[];
  categories: Category[];
  categoryCounts: Map<number, number>;
  searchQuery: string;
  activeCategorySlug: string | null;
  onSearchChange: (q: string) => void;
  onSubmitSearch: () => void;
  onSelectCase: (item: PromptCase) => void;
  onSelectCollection: (categorySlug: string | null, query?: string) => void;
}

const TRENDING_TOPICS = [
  { zh: '3D 微缩等轴测', en: 'Isometric 3D', query: 'isometric' },
  { zh: '商业产品摄影', en: 'Product Studio', query: 'product' },
  { zh: '瑞士海报版式', en: 'Swiss Poster', query: 'poster' },
  { zh: '35mm 胶片人像', en: '35mm Film Portrait', query: 'portrait' },
  { zh: '立体艺术字', en: 'Typography', query: 'typography' },
  { zh: '赛博朋克概念', en: 'Cyberpunk', query: 'cyberpunk' },
];

const CURATED_COLLECTIONS = [
  {
    slug: 'product-ecommerce',
    titleZh: '商业静物与电商主图',
    titleEn: 'Commercial Product Studio',
    descZh: '高转化棚拍光影、包装样机与广告级布光提示词',
    descEn: 'High-conversion packshots, luxury lighting & e-commerce scenes',
    categoryId: 2,
  },
  {
    slug: 'posters-layout',
    titleZh: '海报版式与信息图表',
    titleEn: 'Editorial Posters & Infographics',
    descZh: 'NB3 原生精准图文排版、杂志封面与瑞士网格海报',
    descEn: 'Native typography posters, magazine covers & structured diagrams',
    categoryId: 3,
  },
  {
    slug: '3d-rendering',
    titleZh: '等轴测 3D 与微缩世界',
    titleEn: 'Isometric 3D & Dioramas',
    descZh: '剖面建筑微缩、Octane 材质与盲盒级 PBR 渲染',
    descEn: 'Cutaway miniatures, stylized PBR materials & clay renders',
    categoryId: 7,
  },
  {
    slug: 'portraits-selfies',
    titleZh: '电影质感人像与时尚大片',
    titleEn: 'Cinematic Portraits & Fashion',
    descZh: 'Kodak Portra 胶片色彩、影棚人像与街拍写实美学',
    descEn: 'Analog film portraiture, editorial fashion & natural light studies',
    categoryId: 1,
  },
];

export function HeroShowcase({
  lang,
  totalPublished,
  featuredCases,
  categoryCounts,
  searchQuery,
  activeCategorySlug,
  onSearchChange,
  onSubmitSearch,
  onSelectCase,
  onSelectCollection,
}: HeroShowcaseProps) {
  const isZh = lang === 'zh';

  // Pick 4 visually diverse showcase items (preferring real high-res remote images)
  const mosaicItems = useMemo(() => {
    const withImg = featuredCases.filter((c) => Boolean(c.imageUrl));
    const pool = withImg.length >= 4 ? withImg : featuredCases;
    const picked: PromptCase[] = [];
    const seenCats = new Set<number>();

    for (const item of pool) {
      if (picked.length >= 4) break;
      if (!seenCats.has(item.categoryId)) {
        seenCats.add(item.categoryId);
        picked.push(item);
      }
    }
    for (const item of pool) {
      if (picked.length >= 4) break;
      if (!picked.includes(item)) picked.push(item);
    }
    return picked;
  }, [featuredCases]);

  // Representative thumbnail for each curated editorial collection
  const collectionThumb = useMemo(() => {
    const map = new Map<number, PromptCase>();
    for (const c of featuredCases) {
      if (!map.has(c.categoryId) && c.imageUrl) {
        map.set(c.categoryId, c);
      }
    }
    for (const c of featuredCases) {
      if (!map.has(c.categoryId)) {
        map.set(c.categoryId, c);
      }
    }
    return map;
  }, [featuredCases]);

  const primaryShowcase = mosaicItems[0];
  const secondaryShowcases = mosaicItems.slice(1, 4);

  return (
    <section
      aria-label={isZh ? '核心视觉与检索入口' : 'Featured Showcase & Search'}
      className="space-y-6 pb-7 border-b border-zinc-200 dark:border-zinc-800"
    >
      {/* Widescreen 12-Column Asymmetric Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {/* Left Column: Editorial Authority + Integrated Search + Quick Topics */}
        <div className="lg:col-span-6 flex flex-col justify-center gap-5 py-1">
          <div className="space-y-3">
            <p className="text-xs font-mono tracking-wide text-zinc-500 dark:text-zinc-400">
              {isZh
                ? 'Nano Banana 3 · Pro · 2.1 开源视觉提示词库'
                : 'Nano Banana 3 · Pro · 2.1 Open Prompt Archive'}
            </p>

            <h1 className="font-display text-[2rem] sm:text-5xl xl:text-[3.25rem] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.1] text-balance">
              {isZh ? (
                <>
                  <span className="whitespace-nowrap">Nano Banana</span> 专业提示词视觉灵感库
                </>
              ) : (
                <>
                  The Visual Prompt Index for <span className="whitespace-nowrap">Nano Banana</span>
                </>
              )}
            </h1>

            <p className="text-sm sm:text-[15px] text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              {isZh
                ? `汇聚全球 7 大开源仓库与一线创作者的 ${totalPublished.toLocaleString()}+ 条实测高质文生图样本。支持中英文全文检索、提示词语法拆解、收藏归档与一键复用。`
                : `Search ${totalPublished.toLocaleString()}+ verified open-source AI image prompts across 12 creative disciplines. Inspect prompt anatomy, bookmark favorites, and copy production-ready syntax in one click.`}
            </p>
          </div>

          {/* Integrated Command Search Bar */}
          <div className="space-y-3 pt-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitSearch();
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
            >
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  aria-label={isZh ? '快速检索全库提示词' : 'Search all prompts'}
                  placeholder={
                    isZh
                      ? '输入风格、主体或场景，如「香水广告」「赛博街景」「3D 微缩」...'
                      : 'Search style, lens, or subject (e.g. "perfume studio", "isometric")...'
                  }
                  className="w-full h-11 pl-11 pr-12 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-[#F5C400] focus:ring-2 focus:ring-zinc-950/10 dark:focus:ring-[#F5C400]/20 transition-colors"
                />
                <kbd
                  aria-hidden="true"
                  className="hidden sm:inline-flex items-center justify-center px-1.5 h-6 text-[11px] font-mono text-zinc-400 dark:text-zinc-500 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                >
                  /
                </kbd>
              </div>
              <button
                type="submit"
                className="h-11 px-5 text-sm font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-[#F5C400] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
              >
                {isZh ? '立即检索' : 'Search Index'}
              </button>
            </form>

            {/* Clickable Trending Topics (40px touch targets on mobile) */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="text-zinc-500 dark:text-zinc-400 font-medium inline-flex items-center gap-1 mr-0.5">
                <Sparkles className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                {isZh ? '热门方向:' : 'Trending:'}
              </span>
              {TRENDING_TOPICS.map((topic) => (
                <button
                  key={topic.query}
                  type="button"
                  onClick={() => {
                    onSelectCollection(null, topic.query);
                    onSubmitSearch();
                  }}
                  className="min-h-[40px] sm:min-h-[36px] px-3 inline-flex items-center text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-500 hover:text-zinc-950 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                >
                  {isZh ? topic.zh : topic.en}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Compact Bounded Widescreen Featured Visual Mosaic */}
        <div className="lg:col-span-6 grid grid-cols-12 gap-3 h-[340px] sm:h-[380px] xl:h-[400px] overflow-hidden">
          {primaryShowcase && (
            <button
              type="button"
              onClick={() => onSelectCase(primaryShowcase)}
              className="col-span-12 sm:col-span-7 relative rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-200 dark:border-zinc-800 group text-left cursor-pointer h-[220px] sm:h-full min-h-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-[#F5C400]"
            >
              <CaseArtwork
                item={primaryShowcase}
                alt={isZh ? primaryShowcase.titleZh : primaryShowcase.titleEn}
                priority
                fill
                className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 bottom-0 p-4 pt-12 bg-gradient-to-t from-black/92 via-black/60 to-transparent text-white">
                <p className="text-[11px] font-mono text-[#F5C400]">
                  {isZh ? '精选主推' : 'Featured Work'} · {primaryShowcase.model} · {primaryShowcase.resolution}
                </p>
                <p className="text-sm sm:text-base font-semibold line-clamp-1 mt-0.5">
                  {isZh ? primaryShowcase.titleZh : primaryShowcase.titleEn}
                </p>
                <p className="text-xs text-zinc-200 line-clamp-1 mt-0.5">
                  {formatReadablePromptPreview(
                    primaryShowcase.promptText,
                    isZh ? primaryShowcase.promptZhSummary : undefined,
                  )}
                </p>
              </div>
            </button>
          )}

          <div className="col-span-12 sm:col-span-5 grid grid-cols-3 sm:grid-cols-1 sm:grid-rows-3 gap-3 h-[108px] sm:h-full min-h-0 overflow-hidden">
            {secondaryShowcases.map((item) => {
              const title = isZh ? item.titleZh : item.titleEn;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectCase(item)}
                  className="relative rounded-xl overflow-hidden bg-zinc-900 border border-zinc-200 dark:border-zinc-800 group text-left cursor-pointer h-full min-h-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-[#F5C400]"
                >
                  <CaseArtwork
                    item={item}
                    alt={title}
                    priority
                    fill
                    className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-x-0 bottom-0 px-3 py-2 pt-8 bg-gradient-to-t from-black/92 via-black/55 to-transparent text-white">
                    <p className="text-xs font-medium line-clamp-1">{title}</p>
                    <p className="text-[10px] font-mono text-zinc-200 hidden sm:block">
                      {item.model} · {item.aspectRatio}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full-Width 4-Column Quantitative Credibility Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isZh ? '线上实测提示词库容' : 'Verified Live Prompt Index'}
          </p>
          <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
            {totalPublished.toLocaleString()}{' '}
            <span className="text-xs font-sans font-normal text-zinc-500 dark:text-zinc-400">
              {isZh ? '条已去重入库' : 'deduplicated'}
            </span>
          </p>
        </div>
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isZh ? '完整提示词与参数覆盖' : 'Complete Prompt Coverage'}
          </p>
          <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
            100.0%{' '}
            <span className="text-xs font-sans font-normal text-zinc-500 dark:text-zinc-400">
              {isZh ? '一键可复现' : 'reproducible'}
            </span>
          </p>
        </div>
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isZh ? '开源仓库同步节奏' : 'Open-Source Sync Cadence'}
          </p>
          <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
            4h{' '}
            <span className="text-xs font-sans font-normal text-zinc-500 dark:text-zinc-400">
              {isZh ? '7 大开源信源直连' : '7 GitHub datasets'}
            </span>
          </p>
        </div>
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isZh ? '支持模型与合规凭证' : 'Model & Provenance Scope'}
          </p>
          <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
            NB3 · Pro · 2.1
          </p>
        </div>
      </div>

      {/* 4-Column Curated Editorial Collections Strip */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm sm:text-base font-semibold text-zinc-950 dark:text-zinc-50">
            {isZh ? '精选主题专题' : 'Curated Editorial Collections'}
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:inline">
            {isZh ? '点击专题直达对应高质样本集' : 'Click any collection to filter the index'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {CURATED_COLLECTIONS.map((col) => {
            const thumb = collectionThumb.get(col.categoryId);
            const count = categoryCounts.get(col.categoryId) || 0;
            const active = activeCategorySlug === col.slug;
            return (
              <button
                key={col.slug}
                type="button"
                onClick={() => onSelectCollection(active ? null : col.slug, '')}
                className={`p-3 rounded-xl border text-left transition-colors flex items-center gap-3.5 cursor-pointer group ${
                  active
                    ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                    : 'bg-white dark:bg-zinc-900/90 text-zinc-950 dark:text-zinc-100 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/40 dark:border-zinc-700/60">
                  {thumb && (
                    <CaseArtwork
                      item={thumb}
                      alt={isZh ? col.titleZh : col.titleEn}
                      fill
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs sm:text-sm font-semibold truncate">
                      {isZh ? col.titleZh : col.titleEn}
                    </p>
                    <ArrowUpRight
                      className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                        active ? 'text-[#F5C400] dark:text-zinc-950' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <p
                    className={`text-[11px] line-clamp-1 ${
                      active ? 'text-zinc-300 dark:text-zinc-800' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {isZh ? col.descZh : col.descEn}
                  </p>
                  <p
                    className={`text-[11px] font-mono tabular-nums ${
                      active ? 'text-[#F5C400] dark:text-zinc-950 font-semibold' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {count.toLocaleString()} {isZh ? '条样本' : 'prompts'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
