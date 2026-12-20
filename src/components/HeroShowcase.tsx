import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Search,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { Category, Language, NanoModel, PromptCase } from '../types/case';
import { formatReadablePromptPreview } from '../lib/promptPreview';
import {
  CURATED_HERO_THEMES,
  getNextSlideIndex,
} from '../lib/heroThemes';
import {
  buildPersonalizedThemeSlides,
  type TasteSignal,
  type VisitorTasteProfile,
} from '../lib/personalization';
import { CaseArtwork } from './CaseArtwork';

interface HeroShowcaseProps {
  lang: Language;
  totalPublished: number;
  nb3Count: number;
  featuredCases: PromptCase[];
  categories: Category[];
  categoryCounts: Map<number, number>;
  tasteProfile: VisitorTasteProfile;
  onRecordTaste: (signal: TasteSignal) => void;
  searchQuery: string;
  activeCategorySlug: string | null;
  activeModels: NanoModel[];
  onSearchChange: (q: string) => void;
  onSubmitSearch: () => void;
  onSelectCase: (item: PromptCase) => void;
  onSelectCollection: (
    categorySlug: string | null,
    query?: string,
    modelFilter?: NanoModel | null,
  ) => void;
}

const TRENDING_TOPICS = [
  { zh: 'Nano Banana 3', en: 'Nano Banana 3', query: '', model: 'nano-banana-3' as NanoModel },
  { zh: '3D 微缩等轴测', en: 'Isometric 3D', query: 'isometric', model: null },
  { zh: '商业产品摄影', en: 'Product Studio', query: 'product', model: null },
  { zh: '瑞士海报版式', en: 'Swiss Poster', query: 'poster', model: null },
  { zh: '35mm 胶片人像', en: '35mm Film Portrait', query: 'portrait', model: null },
  { zh: '赛博朋克概念', en: 'Cyberpunk', query: 'cyberpunk', model: null },
];

const SUBFRAME_INTERVAL_MS = 2800;

export function HeroShowcase({
  lang,
  totalPublished,
  nb3Count,
  featuredCases,
  categoryCounts,
  tasteProfile,
  onRecordTaste,
  searchQuery,
  activeCategorySlug,
  activeModels,
  onSearchChange,
  onSubmitSearch,
  onSelectCase,
  onSelectCollection,
}: HeroShowcaseProps) {
  const isZh = lang === 'zh';

  const [waveIndex, setWaveIndex] = useState(0);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [activeArtworkIndex, setActiveArtworkIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [parallaxOffset, setParallaxOffset] = useState(0);

  // Personalized ("千人千面") wave-rotating themes: each visitor & each wave gets fresh rankings and artworks
  const slides = useMemo(
    () => buildPersonalizedThemeSlides(CURATED_HERO_THEMES, featuredCases, tasteProfile, waveIndex, 4),
    [featuredCases, tasteProfile, waveIndex],
  );

  const safeSlideIndex =
    slides.length > 0 ? Math.min(activeSlideIndex, slides.length - 1) : 0;
  const activeSlide = slides[safeSlideIndex];
  const slideArtworks = activeSlide?.artworks || [];
  const safeArtworkIndex =
    slideArtworks.length > 0 ? Math.min(activeArtworkIndex, slideArtworks.length - 1) : 0;
  const heroArtwork = slideArtworks[safeArtworkIndex] || slideArtworks[0];

  // Scroll World: Subtle clamped parallax depth on hero stage (compositor-only, honors reduced-motion)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      return;
    }
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const clamped = Math.min(20, Math.max(0, window.scrollY * 0.04));
        setParallaxOffset(clamped);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Dual-level automatic rotation:
  // 1) Rotates through the 4 detail artworks inside the current theme every 2.8s
  // 2) Advances to the next curated theme after showing all 4 frames
  // 3) Advances waveIndex after a full 6-theme cycle to pull fresh personalized works
  useEffect(() => {
    if (isPaused || isHovered || slides.length === 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const frameCount = Math.max(1, slideArtworks.length);
    const timer = window.setInterval(() => {
      setActiveArtworkIndex((prevArt) => {
        if (prevArt + 1 < frameCount) {
          return prevArt + 1;
        }
        // Finished all 4 detail frames of this theme -> advance to next theme (and bump wave on full loop)
        setActiveSlideIndex((prevSlide) => {
          const nextSlide = getNextSlideIndex(prevSlide, slides.length, 1);
          if (nextSlide === 0 && slides.length > 1) {
            setWaveIndex((w) => w + 1);
          }
          return nextSlide;
        });
        return 0;
      });
    }, SUBFRAME_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isPaused, isHovered, slides.length, slideArtworks.length]);

  const handleGoToSlide = (nextIdx: number) => {
    setActiveSlideIndex(nextIdx);
    setActiveArtworkIndex(0);
    const targetTheme = slides[nextIdx]?.theme;
    if (targetTheme) {
      onRecordTaste({
        themeId: targetTheme.id,
        categoryId: targetTheme.categoryId,
        model: targetTheme.modelFilter,
        weight: 3,
      });
    }
  };

  const handleStepSlide = (delta: number) => {
    setActiveSlideIndex((prev) => getNextSlideIndex(prev, slides.length, delta));
    setActiveArtworkIndex(0);
  };

  const handleRemixWave = () => {
    setWaveIndex((w) => w + 1);
    setActiveArtworkIndex(0);
  };

  const getThemeCount = (slideIndex: number): number => {
    const theme = slides[slideIndex]?.theme;
    if (!theme) return 0;
    if (theme.modelFilter === 'nano-banana-3') return nb3Count;
    if (theme.categoryId !== undefined) return categoryCounts.get(theme.categoryId) || 0;
    return totalPublished;
  };

  const activeTheme = activeSlide?.theme;
  const activeThemeCount = getThemeCount(safeSlideIndex);

  return (
    <section
      aria-label={isZh ? '核心视觉轮播与检索入口' : 'Featured Editorial Carousel & Search'}
      className="space-y-6 pb-7 border-b border-zinc-200 dark:border-zinc-800"
    >
      {/* Widescreen 12-Column Asymmetric Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left Column: Hallmark Anti-Eyebrow Editorial Authority + Command Search + Quick Topics */}
        <div className="lg:col-span-5 flex flex-col justify-center gap-5 py-1">
          <div className="space-y-3.5">
            <h1 className="font-display text-[2.1rem] sm:text-4xl xl:text-[3.05rem] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.1] text-balance">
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
                ? `汇聚全球 29 大开源仓库与一线创作者的 ${totalPublished.toLocaleString()}+ 条实测文生图样本（含 ${nb3Count.toLocaleString()}+ 条 Nano Banana 3 旗舰主图与提示词），支持中英全文检索与一键复用。`
                : `Search ${totalPublished.toLocaleString()}+ verified open-source AI image prompts across 29 repositories—including ${nb3Count.toLocaleString()}+ Nano Banana 3 flagship prompts—with instant syntax inspection and one-click copy.`}
            </p>
          </div>

          {/* Integrated Command Search Bar (16px mobile input font prevents iOS zoom) */}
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
                      ? '搜索风格、主体或 NB3 能力，如「透明 PNG」「香水广告」「3D 微缩」...'
                      : 'Search style, lens, or NB3 capability (e.g. "isometric", "perfume")...'
                  }
                  className="w-full h-11 pl-11 pr-12 bg-[var(--surface-card)] border border-zinc-300 dark:border-zinc-700 rounded-xl text-base sm:text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-[#F5C400] focus:ring-2 focus:ring-zinc-950/10 dark:focus:ring-[#F5C400]/20 transition-colors"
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
                className="btn-tactile h-11 px-5 text-sm font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-[#F5C400] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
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
              {TRENDING_TOPICS.map((topic) => {
                const isNb3Active =
                  topic.model === 'nano-banana-3' && activeModels.includes('nano-banana-3');
                return (
                  <button
                    key={topic.en}
                    type="button"
                    onClick={() => {
                      onSelectCollection(null, topic.query, topic.model);
                      onSubmitSearch();
                    }}
                    className={`min-h-[40px] sm:min-h-[36px] px-3 inline-flex items-center rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      isNb3Active
                        ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400] font-semibold'
                        : 'text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-500 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {isZh ? topic.zh : topic.en}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Editorial Blockbuster Carousel (Rotating Curated Themes + Hero Main & Companion Artwork) */}
        <div
          className="lg:col-span-7 grid grid-cols-12 gap-3 h-auto sm:h-[450px] xl:h-[470px]"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handleStepSlide(-1);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              handleStepSlide(1);
            }
          }}
          role="region"
          aria-roledescription="carousel"
          aria-label={isZh ? '首页精选主题大片轮播' : 'Featured Editorial Theme Carousel'}
          data-testid="hero-carousel"
          data-active-theme={activeTheme?.id || ''}
          data-active-artwork-index={String(safeArtworkIndex)}
          data-wave-index={String(waveIndex)}
        >
          {/* Main Hero Blockbuster Stage (Jakub layered elevation shadow + Scroll World clamped parallax) */}
          <div className="col-span-12 sm:col-span-9 relative rounded-2xl overflow-hidden bg-zinc-950 border border-[var(--border-hairline)] shadow-[var(--shadow-stage)] min-h-[360px] sm:min-h-0 sm:h-full">
            {heroArtwork && (
              <div
                key={`${activeTheme?.id}-${heroArtwork.id}`}
                className="absolute inset-0 hero-stage-enter"
              >
                <div
                  className="absolute inset-0 will-change-transform"
                  style={{
                    transform:
                      parallaxOffset > 0
                        ? `translate3d(0, ${parallaxOffset.toFixed(1)}px, 0) scale(1.04)`
                        : undefined,
                  }}
                >
                  <CaseArtwork
                    item={heroArtwork}
                    alt={isZh ? heroArtwork.titleZh : heroArtwork.titleEn}
                    priority
                    fill
                    className="absolute inset-0"
                  />
                </div>
              </div>
            )}

            {/* Top Carousel Header Bar: High-Contrast Plate + Prev / Pause / Next Controls */}
            <div className="absolute inset-x-0 top-0 p-3.5 sm:p-4 pb-12 bg-gradient-to-b from-black/90 via-black/55 to-transparent flex items-start justify-between gap-3 z-10">
              <div className="min-w-0 text-white bg-black/45 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-white/12">
                <p className="text-[11px] font-mono tabular-nums text-[#F5C400] tracking-wide truncate">
                  {activeTheme?.orderLabel} / {String(slides.length).padStart(2, '0')} ·{' '}
                  {isZh ? activeTheme?.titleZh : activeTheme?.titleEn}
                </p>
                <p className="text-xs text-zinc-100 truncate hidden sm:block mt-0.5">
                  {isZh ? activeTheme?.subtitleZh : activeTheme?.subtitleEn}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStepSlide(-1)}
                  aria-label={isZh ? '上一精选主题' : 'Previous featured theme'}
                  className="w-10 h-10 rounded-xl bg-black/55 hover:bg-black/80 text-white border border-white/15 inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  aria-pressed={isPaused}
                  aria-label={
                    isPaused
                      ? isZh
                        ? '继续自动轮播'
                        : 'Resume carousel autoplay'
                      : isZh
                        ? '暂停自动轮播'
                        : 'Pause carousel autoplay'
                  }
                  className="w-10 h-10 rounded-xl bg-black/55 hover:bg-black/80 text-white border border-white/15 inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]"
                >
                  {isPaused ? (
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Pause className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleStepSlide(1)}
                  aria-label={isZh ? '下一精选主题' : 'Next featured theme'}
                  className="w-10 h-10 rounded-xl bg-black/55 hover:bg-black/80 text-white border border-white/15 inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Bottom Measured AAA Scrim: Hero Artwork Title, Prompt Excerpt & Dual Actions */}
            {heroArtwork && activeTheme && (
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 pt-28 bg-gradient-to-t from-black via-black/88 to-transparent text-white z-10 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-100 drop-shadow-xs">
                    <span className="text-[#F5C400]">{heroArtwork.model}</span>
                    <span aria-hidden="true">·</span>
                    <span>{heroArtwork.resolution}</span>
                    <span aria-hidden="true">·</span>
                    <span>{heroArtwork.aspectRatio}</span>
                    <span aria-hidden="true" className="hidden sm:inline">
                      ·
                    </span>
                    <span className="hidden sm:inline truncate">{heroArtwork.source.author}</span>
                  </div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-white line-clamp-1 leading-snug">
                    {isZh ? heroArtwork.titleZh : heroArtwork.titleEn}
                  </h2>
                  <p className="text-xs text-zinc-200 line-clamp-1">
                    {formatReadablePromptPreview(
                      heroArtwork.promptText,
                      isZh ? heroArtwork.promptZhSummary : undefined,
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onSelectCase(heroArtwork)}
                    className="min-h-[40px] px-4 text-xs font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span>{isZh ? '查看此图提示词' : 'Inspect Prompt'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectCollection(
                        activeTheme.categorySlug,
                        '',
                        activeTheme.modelFilter ?? null,
                      )
                    }
                    className="min-h-[40px] px-4 text-xs font-medium text-white bg-white/14 hover:bg-white/24 border border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 backdrop-blur-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]"
                  >
                    <span>
                      {isZh
                        ? `浏览主题全部 (${activeThemeCount.toLocaleString()})`
                        : `Explore Theme (${activeThemeCount.toLocaleString()})`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Synchronized 4-Artwork Filmstrip (Click any frame to rotate the Main Hero Artwork) */}
          <div
            className="col-span-12 sm:col-span-3 grid grid-cols-4 sm:grid-cols-1 sm:grid-rows-4 gap-2.5 h-[84px] sm:h-full min-h-0"
            aria-label={isZh ? '当前主题主图切换栏' : 'Theme hero artwork selector'}
          >
            {slideArtworks.map((item, idx) => {
              const selected = idx === safeArtworkIndex;
              const label = isZh ? item.titleZh : item.titleEn;
              return (
                <button
                  key={`${activeTheme?.id}-${item.id}`}
                  type="button"
                  onClick={() => setActiveArtworkIndex(idx)}
                  aria-pressed={selected}
                  aria-label={
                    isZh ? `切换主图 ${idx + 1}: ${label}` : `Show hero image ${idx + 1}: ${label}`
                  }
                  className={`btn-tactile relative rounded-xl overflow-hidden bg-zinc-900 text-left cursor-pointer h-full min-h-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                    selected
                      ? 'ring-2 ring-[#F5C400] border border-[#F5C400]'
                      : 'border border-zinc-200 dark:border-zinc-800 opacity-75 hover:opacity-100'
                  }`}
                >
                  <CaseArtwork
                    item={item}
                    alt={label}
                    priority
                    fill
                    className="absolute inset-0"
                  />
                  <div className="absolute inset-x-0 bottom-0 px-2 py-1.5 pt-5 bg-gradient-to-t from-black/90 via-black/45 to-transparent text-white">
                    <p className="text-[11px] font-medium line-clamp-1">{label}</p>
                    <p className="text-[10px] font-mono text-zinc-200 hidden sm:block">
                      {String(idx + 1).padStart(2, '0')} · {item.aspectRatio}
                    </p>
                  </div>
                  {selected && (
                    <span
                      key={`sub-${safeSlideIndex}-${safeArtworkIndex}-${waveIndex}-${isPaused ? 'p' : 'r'}-${isHovered ? 'h' : 'n'}`}
                      aria-hidden="true"
                      className={`absolute inset-x-0 bottom-0 h-[2.5px] bg-[#F5C400] ${
                        !isPaused && !isHovered ? 'hero-subframe-bar' : ''
                      }`}
                    />
                  )}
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
            {isZh ? 'Nano Banana 3 新发布专区' : 'Nano Banana 3 Index'}
          </p>
          <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
            {nb3Count.toLocaleString()}+{' '}
            <span className="text-xs font-sans font-normal text-zinc-500 dark:text-zinc-400">
              {isZh ? '条 NB3 实测' : 'NB3 prompts'}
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
              {isZh ? '29 大开源信源直连' : '29 open-source datasets'}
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

      {/* 6-Theme Personalized ("千人千面") Blockbuster Switcher Rail */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-sm sm:text-base font-semibold text-zinc-950 dark:text-zinc-50">
              {isZh ? '精选主题大片轮播' : 'Curated Editorial Themes'}
            </h2>
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {isZh
                ? `千人千面策展 · 第 ${waveIndex + 1} 轮 · 子图自动轮换`
                : `Tailored Mix · Wave ${waveIndex + 1} · Auto-Cycling Frames`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleRemixWave}
            data-testid="hero-remix-button"
            className="btn-tactile min-h-[36px] px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-[var(--surface-card)] border border-[var(--border-hairline)] hover:border-zinc-900 dark:hover:border-[#F5C400] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]"
          >
            <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isZh ? '换一批推荐' : 'Remix Wave'}</span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label={isZh ? '精选主题切换栏' : 'Curated theme selector'}
          className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3"
        >
          {slides.map((slide, idx) => {
            const cover = slide.artworks[0];
            const count = getThemeCount(idx);
            const isActiveSlide = idx === safeSlideIndex;
            const isFilteredActive =
              (slide.theme.categorySlug !== null &&
                activeCategorySlug === slide.theme.categorySlug) ||
              (slide.theme.modelFilter === 'nano-banana-3' &&
                activeModels.includes('nano-banana-3'));

            return (
              <button
                key={slide.theme.id}
                type="button"
                role="tab"
                aria-selected={isActiveSlide}
                onClick={() => handleGoToSlide(idx)}
                className={`relative p-2.5 rounded-xl border text-left transition-colors flex items-center gap-2.5 cursor-pointer group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                  isActiveSlide
                    ? 'bg-zinc-950 dark:bg-zinc-900 text-white border-zinc-950 dark:border-[#F5C400]'
                    : 'bg-white dark:bg-zinc-900/70 text-zinc-950 dark:text-zinc-100 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-zinc-200 dark:bg-zinc-800">
                  {cover && (
                    <CaseArtwork
                      item={cover}
                      alt={isZh ? slide.theme.titleZh : slide.theme.titleEn}
                      fill
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    className={`text-[10px] font-mono tabular-nums ${
                      isActiveSlide ? 'text-[#F5C400]' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {slide.theme.orderLabel} · {count.toLocaleString()}
                    {isFilteredActive ? (isZh ? ' · 筛选中' : ' · Filtered') : ''}
                  </p>
                  <p className="text-xs font-semibold truncate">
                    {isZh ? slide.theme.titleZh : slide.theme.titleEn}
                  </p>
                </div>
                {isActiveSlide && (
                  <span
                    key={`prog-${safeSlideIndex}-${isPaused ? 'p' : 'r'}-${isHovered ? 'h' : 'n'}`}
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-0.5 bg-[#F5C400] ${
                      !isPaused && !isHovered ? 'hero-progress-bar' : ''
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
