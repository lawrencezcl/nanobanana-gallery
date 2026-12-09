import { useState, type RefObject } from 'react';
import { Search, SlidersHorizontal, Shuffle, X, Bookmark, LayoutGrid, Grid3X3 } from 'lucide-react';
import type {
  AspectRatio,
  Category,
  FilterState,
  Language,
  NanoModel,
  ResolutionTier,
  SortOption,
} from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';

const MODEL_OPTIONS: { value: NanoModel; label: string }[] = [
  { value: 'nano-banana-3', label: 'Nano Banana 3' },
  { value: 'nano-banana-pro', label: 'Nano Banana Pro' },
  { value: 'nano-banana-2.1', label: 'Nano Banana 2.1' },
];

const ASPECT_OPTIONS: AspectRatio[] = ['3:4', '4:3', '1:1', '16:9', '9:16'];
const RESOLUTION_OPTIONS: ResolutionTier[] = ['1K', '2K', '4K', '8K'];

interface FilterBarProps {
  lang: Language;
  categories: Category[];
  categoryCounts: Map<number, number>;
  filters: FilterState;
  totalMatching: number;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  hideCategories?: boolean;
  savedCount?: number;
  savedOnly?: boolean;
  onToggleSavedOnly?: () => void;
  desktopCols?: 4 | 5;
  onChangeDesktopCols?: (cols: 4 | 5) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}

export function FilterBar({
  lang,
  categories,
  categoryCounts,
  filters,
  totalMatching,
  onChange,
  onReset,
  hideCategories = false,
  savedCount = 0,
  savedOnly = false,
  onToggleSavedOnly,
  desktopCols = 5,
  onChangeDesktopCols,
  searchInputRef,
}: FilterBarProps) {
  const t = TRANSLATIONS[lang];
  const [showAdvanced, setShowAdvanced] = useState(false);

  const activeFacetCount =
    filters.models.length +
    filters.aspectRatios.length +
    filters.resolutions.length +
    filters.styleTags.length;

  const hasAnyFilter =
    filters.query.trim().length > 0 ||
    filters.categorySlug !== null ||
    activeFacetCount > 0 ||
    savedOnly;

  const toggleItem = <T,>(arr: T[], val: T): T[] =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

  const handleSortChange = (sort: SortOption) => {
    onChange({
      ...filters,
      sort,
      randomSeed: sort === 'random' ? Date.now() : filters.randomSeed,
    });
  };

  return (
    <section aria-label={lang === 'zh' ? '搜索与筛选' : 'Search and Filters'} className="space-y-4">
      {/* Search & Primary Controls Row */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="gallery-search" className="sr-only">
            {t.hero.searchPlaceholder}
          </label>
          <input
            ref={searchInputRef}
            id="gallery-search"
            type="search"
            value={filters.query}
            onChange={(e) => onChange({ ...filters, query: e.target.value })}
            placeholder={t.hero.searchPlaceholder}
            className="w-full h-11 pl-10 pr-10 bg-white border border-zinc-200 rounded-xl text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 transition-colors"
          />
          {filters.query && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, query: '' })}
              aria-label={lang === 'zh' ? '清除搜索词' : 'Clear search'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sort segmented control + Saved toggle + Density + Advanced filter toggle */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <div
            role="group"
            aria-label={lang === 'zh' ? '排序方式' : 'Sort order'}
            className="inline-flex items-center p-1 bg-zinc-100 rounded-xl border border-zinc-200/80"
          >
            {(
              [
                { id: 'latest', label: t.filters.sortLatest },
                { id: 'popular', label: t.filters.sortPopular },
                { id: 'random', label: t.filters.sortRandom },
              ] as { id: SortOption; label: string }[]
            ).map((opt) => {
              const active = filters.sort === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSortChange(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {opt.id === 'random' && <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />}
                  {opt.label}
                </button>
              );
            })}
          </div>

          {onToggleSavedOnly && (
            <button
              type="button"
              onClick={onToggleSavedOnly}
              aria-pressed={savedOnly}
              className={`h-11 px-3.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                savedOnly
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'bg-white text-zinc-800 border-zinc-200 hover:border-zinc-400'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${savedOnly ? 'fill-[#F5C400] text-[#F5C400]' : ''}`}
                aria-hidden="true"
              />
              <span>{lang === 'zh' ? '已收藏' : 'Saved'}</span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  savedOnly ? 'text-[#F5C400]' : 'text-zinc-400'
                }`}
              >
                {savedCount}
              </span>
            </button>
          )}

          {onChangeDesktopCols && (
            <div
              role="group"
              aria-label={lang === 'zh' ? '桌面大屏列数' : 'Desktop grid density'}
              className="hidden xl:inline-flex items-center p-1 bg-zinc-100 rounded-xl border border-zinc-200/80"
            >
              <button
                type="button"
                onClick={() => onChangeDesktopCols(4)}
                aria-pressed={desktopCols === 4}
                title={lang === 'zh' ? '4 列舒适视图' : '4-column comfortable view'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  desktopCols === 4
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onChangeDesktopCols(5)}
                aria-pressed={desktopCols === 5}
                title={lang === 'zh' ? '5 列大屏视图' : '5-column widescreen view'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  desktopCols === 5
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <Grid3X3 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className={`h-11 px-4 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
              showAdvanced || activeFacetCount > 0
                ? 'bg-zinc-950 text-white border-zinc-950'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-zinc-400'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showAdvanced ? t.filters.hideFilters : t.filters.moreFilters}</span>
            {activeFacetCount > 0 && (
              <span className="font-mono tabular-nums text-[#F5C400]">({activeFacetCount})</span>
            )}
          </button>
        </div>
      </div>

      {/* 12 Category Horizontal Filter Bar */}
      {!hideCategories && (
        <div
          role="tablist"
          aria-label={lang === 'zh' ? '12 大类分类筛选' : '12 Categories'}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filters.categorySlug === null}
            onClick={() => onChange({ ...filters, categorySlug: null })}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filters.categorySlug === null
                ? 'bg-zinc-950 text-white'
                : 'bg-white text-zinc-700 border border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
            }`}
          >
            {t.filters.allCategories}
          </button>
          {categories.map((cat) => {
            const active = filters.categorySlug === cat.slug;
            const count = categoryCounts.get(cat.id) || 0;
            return (
              <button
                key={cat.slug}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  onChange({
                    ...filters,
                    categorySlug: active ? null : cat.slug,
                  })
                }
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-zinc-950 text-white'
                    : 'bg-white text-zinc-700 border border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
                }`}
              >
                <span>{lang === 'zh' ? cat.nameZh : cat.nameEn}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-[#F5C400]' : 'text-zinc-400'
                  }`}
                >
                  {count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Expandable Multi-Facet Filter Bar (Model × Aspect Ratio × Resolution) */}
      {showAdvanced && (
        <div className="p-4 bg-white border border-zinc-200 rounded-xl grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Model */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500">{t.filters.model}</p>
            <div className="flex flex-wrap gap-1.5">
              {MODEL_OPTIONS.map((m) => {
                const active = filters.models.includes(m.value);
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() =>
                      onChange({ ...filters, models: toggleItem(filters.models, m.value) })
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500">{t.filters.aspect}</p>
            <div className="flex flex-wrap gap-1.5">
              {ASPECT_OPTIONS.map((ratio) => {
                const active = filters.aspectRatios.includes(ratio);
                return (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filters,
                        aspectRatios: toggleItem(filters.aspectRatios, ratio),
                      })
                    }
                    className={`px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {ratio}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500">{t.filters.resolution}</p>
            <div className="flex flex-wrap gap-1.5">
              {RESOLUTION_OPTIONS.map((res) => {
                const active = filters.resolutions.includes(res);
                return (
                  <button
                    key={res}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filters,
                        resolutions: toggleItem(filters.resolutions, res),
                      })
                    }
                    className={`px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {res}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Results count & Active Tag / Reset Strip */}
      <div className="flex items-center justify-between gap-4 text-xs text-zinc-500 pt-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span>
            {t.filters.showingPrefix}{' '}
            <strong className="font-mono tabular-nums text-zinc-950">
              {totalMatching.toLocaleString()}
            </strong>{' '}
            {t.filters.showingSuffix}
          </span>
          {filters.styleTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() =>
                onChange({
                  ...filters,
                  styleTags: filters.styleTags.filter((x) => x !== tag),
                })
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 bg-zinc-200/80 text-zinc-900 rounded-md hover:bg-zinc-300 cursor-pointer"
            >
              <span>#{tag}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ))}
        </div>

        {hasAnyFilter && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline underline-offset-4 whitespace-nowrap cursor-pointer"
          >
            {t.filters.reset}
          </button>
        )}
      </div>
    </section>
  );
}
