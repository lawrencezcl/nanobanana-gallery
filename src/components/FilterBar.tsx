import { useState, type RefObject } from 'react';
import {
  Search,
  SlidersHorizontal,
  Shuffle,
  X,
  Bookmark,
  LayoutGrid,
  Grid3X3,
  Sun,
  Moon,
} from 'lucide-react';
import type {
  AspectRatio,
  Category,
  FilterState,
  Language,
  NanoModel,
  PromptContentType,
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
const CONTENT_TYPE_OPTIONS: { value: PromptContentType | 'all'; zh: string; en: string }[] = [
  { value: 'all', zh: '全部类型', en: 'All Types' },
  { value: 'ready_prompt', zh: '可直接复制', en: 'Ready to Use' },
  { value: 'template', zh: '含变量模板', en: 'Template' },
  { value: 'structured_prompt', zh: '结构化 JSON', en: 'JSON Prompt' },
];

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
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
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
  theme = 'light',
  onToggleTheme,
  searchInputRef,
}: FilterBarProps) {
  const t = TRANSLATIONS[lang];
  const isZh = lang === 'zh';
  const [showAdvanced, setShowAdvanced] = useState(false);

  const activeFacetCount =
    filters.models.length +
    filters.aspectRatios.length +
    filters.resolutions.length +
    filters.styleTags.length +
    (filters.contentType && filters.contentType !== 'all' ? 1 : 0);

  const hasAnyFilter =
    filters.query.trim().length > 0 ||
    filters.categorySlug !== null ||
    activeFacetCount > 0 ||
    savedOnly;

  const activeCategoryObj = filters.categorySlug
    ? categories.find((c) => c.slug === filters.categorySlug) || null
    : null;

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
    <section aria-label={isZh ? '搜索与筛选' : 'Search and Filters'} className="space-y-4">
      {/* Search & Primary Controls Row */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
            className="w-full h-11 pl-10 pr-10 bg-[var(--surface-card)] border border-zinc-200 dark:border-zinc-800 rounded-xl text-base sm:text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-900 dark:focus:border-[#F5C400] focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-[#F5C400]/20 transition-colors"
          />
          {filters.query && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, query: '' })}
              aria-label={isZh ? '清除搜索词' : 'Clear search'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sort segmented control + Saved toggle + Density + Studio Darkroom Theme + Advanced filter toggle */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <div
            role="group"
            aria-label={isZh ? '排序方式' : 'Sort order'}
            className="inline-flex items-center p-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl border border-zinc-200/80 dark:border-zinc-800"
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
                  className={`min-h-[36px] px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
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
                  ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                  : 'bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${
                  savedOnly ? 'fill-[#F5C400] text-[#F5C400] dark:fill-zinc-950 dark:text-zinc-950' : ''
                }`}
                aria-hidden="true"
              />
              <span>{isZh ? '已收藏' : 'Saved'}</span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  savedOnly ? 'text-[#F5C400] dark:text-zinc-950' : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                {savedCount}
              </span>
            </button>
          )}

          {onChangeDesktopCols && (
            <div
              role="group"
              aria-label={isZh ? '桌面大屏列数' : 'Desktop grid density'}
              className="hidden xl:inline-flex items-center p-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl border border-zinc-200/80 dark:border-zinc-800"
            >
              <button
                type="button"
                onClick={() => onChangeDesktopCols(4)}
                aria-pressed={desktopCols === 4}
                title={isZh ? '4 列舒适视图' : '4-column comfortable view'}
                className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  desktopCols === 4
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onChangeDesktopCols(5)}
                aria-pressed={desktopCols === 5}
                title={isZh ? '5 列大屏视图' : '5-column widescreen view'}
                className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  desktopCols === 5
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Grid3X3 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-pressed={theme === 'dark'}
              aria-label={
                theme === 'dark'
                  ? isZh
                    ? '切换为画廊浅色模式'
                    : 'Switch to Gallery Daylight theme'
                  : isZh
                    ? '切换为暗房深色模式'
                    : 'Switch to Studio Darkroom theme'
              }
              title={
                theme === 'dark'
                  ? isZh
                    ? '画廊浅色模式'
                    : 'Gallery Daylight'
                  : isZh
                    ? '暗房深色模式'
                    : 'Studio Darkroom'
              }
              className="h-11 px-3 text-xs font-medium rounded-xl border bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#F5C400]" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-zinc-600" aria-hidden="true" />
              )}
              <span className="hidden 2xl:inline">
                {theme === 'dark'
                  ? isZh
                    ? '浅色画廊'
                    : 'Daylight'
                  : isZh
                    ? '暗房模式'
                    : 'Darkroom'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className={`h-11 px-4 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
              showAdvanced || activeFacetCount > 0
                ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                : 'bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showAdvanced ? t.filters.hideFilters : t.filters.moreFilters}</span>
            {activeFacetCount > 0 && (
              <span className="font-mono tabular-nums text-[#F5C400] dark:text-zinc-950">
                ({activeFacetCount})
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 12 Category Horizontal Filter Bar (40px touch targets) */}
      {!hideCategories && (
        <div
          role="tablist"
          aria-label={isZh ? '12 大类分类筛选' : '12 Categories'}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filters.categorySlug === null}
            onClick={() => onChange({ ...filters, categorySlug: null })}
            className={`min-h-[40px] px-3.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center ${
              filters.categorySlug === null
                ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 font-semibold'
                : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 hover:text-zinc-950 dark:hover:text-white'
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
                className={`min-h-[40px] px-3.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 font-semibold'
                    : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                <span>{isZh ? cat.nameZh : cat.nameEn}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-[#F5C400] dark:text-zinc-950' : 'text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  {count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Expandable Multi-Facet Filter Bar (Model × Aspect Ratio × Resolution × Content Type) */}
      {showAdvanced && (
        <div className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Model */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{t.filters.model}</p>
            <div className="flex flex-wrap gap-2">
              {MODEL_OPTIONS.map((m) => {
                const active = filters.models.includes(m.value);
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() =>
                      onChange({ ...filters, models: toggleItem(filters.models, m.value) })
                    }
                    className={`min-h-[36px] px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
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
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{t.filters.aspect}</p>
            <div className="flex flex-wrap gap-2">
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
                    className={`min-h-[36px] px-3 text-xs font-mono tabular-nums font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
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
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {t.filters.resolution}
            </p>
            <div className="flex flex-wrap gap-2">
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
                    className={`min-h-[36px] px-3 text-xs font-mono tabular-nums font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    {res}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt Content Type (Ready / Template / Structured JSON) */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {isZh ? '内容形态' : 'Prompt Type'}
            </p>
            <div className="flex flex-wrap gap-2">
              {CONTENT_TYPE_OPTIONS.map((opt) => {
                const current = filters.contentType ?? 'all';
                const active = current === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onChange({
                        ...filters,
                        contentType: opt.value,
                      })
                    }
                    className={`min-h-[36px] px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    {isZh ? opt.zh : opt.en}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Results Count & Removable Active Filter Chips Strip */}
      <div className="flex items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400 pt-1 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span>
            {t.filters.showingPrefix}{' '}
            <strong className="font-mono tabular-nums text-zinc-950 dark:text-zinc-50">
              {totalMatching.toLocaleString()}
            </strong>{' '}
            {t.filters.showingSuffix}
          </span>

          {filters.query.trim() && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, query: '' })}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-md hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <span>“{filters.query.trim()}”</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {!hideCategories && activeCategoryObj && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, categorySlug: null })}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-md hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <span>{isZh ? activeCategoryObj.nameZh : activeCategoryObj.nameEn}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {filters.models.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() =>
                onChange({ ...filters, models: filters.models.filter((x) => x !== m) })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-md hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer font-mono"
            >
              <span>{m}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ))}

          {filters.aspectRatios.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() =>
                onChange({
                  ...filters,
                  aspectRatios: filters.aspectRatios.filter((x) => x !== r),
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-md hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer font-mono"
            >
              <span>{r}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ))}

          {filters.resolutions.map((res) => (
            <button
              key={res}
              type="button"
              onClick={() =>
                onChange({
                  ...filters,
                  resolutions: filters.resolutions.filter((x) => x !== res),
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-md hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer font-mono"
            >
              <span>{res}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ))}

          {filters.contentType && filters.contentType !== 'all' && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, contentType: 'all' })}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-md hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <span>
                {CONTENT_TYPE_OPTIONS.find((o) => o.value === filters.contentType)?.[
                  isZh ? 'zh' : 'en'
                ] || filters.contentType}
              </span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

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
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-md hover:bg-zinc-300 dark:hover:bg-zinc-700 cursor-pointer"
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
            className="min-h-[36px] px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 whitespace-nowrap cursor-pointer"
          >
            {t.filters.reset}
          </button>
        )}
      </div>
    </section>
  );
}
