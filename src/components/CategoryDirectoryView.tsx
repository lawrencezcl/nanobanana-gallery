import { ArrowLeft } from 'lucide-react';
import type { Category, FilterState, Language, PromptCase } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';
import { CaseArtwork } from './CaseArtwork';
import { MasonryGallery } from './MasonryGallery';
import { FilterBar } from './FilterBar';
import { NewsletterForm } from './NewsletterForm';

interface CategoryDirectoryViewProps {
  lang: Language;
  categories: Category[];
  selectedSlug: string | null;
  allPublishedCases: PromptCase[];
  filteredCases: PromptCase[];
  categoryCounts: Map<number, number>;
  filters: FilterState;
  copiedId: string | null;
  visibleLimit: number;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onSelectCategorySlug: (slug: string | null) => void;
  onFilterChange: (next: FilterState) => void;
  onResetFilters: () => void;
  onSelectCase: (item: PromptCase) => void;
  onCopyPrompt: (item: PromptCase) => void;
  onLoadMore: () => void;
}

export function CategoryDirectoryView({
  lang,
  categories,
  selectedSlug,
  allPublishedCases,
  filteredCases,
  categoryCounts,
  filters,
  copiedId,
  visibleLimit,
  theme = 'light',
  onToggleTheme,
  onSelectCategorySlug,
  onFilterChange,
  onResetFilters,
  onSelectCase,
  onCopyPrompt,
  onLoadMore,
}: CategoryDirectoryViewProps) {
  const t = TRANSLATIONS[lang];
  const activeCategory = selectedSlug
    ? categories.find((c) => c.slug === selectedSlug) || null
    : null;

  if (activeCategory) {
    const toggleTag = (tag: string) => {
      const exists = filters.styleTags.includes(tag);
      onFilterChange({
        ...filters,
        styleTags: exists
          ? filters.styleTags.filter((x) => x !== tag)
          : [...filters.styleTags, tag],
      });
    };

    return (
      <div className="space-y-8">
        <div className="space-y-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => onSelectCategorySlug(null)}
            className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.categoriesPage.backAll}</span>
          </button>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {String(activeCategory.id).padStart(2, '0')} · {t.categoriesPage.expectedShare}{' '}
                {activeCategory.expectedShare}%
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
                {lang === 'zh' ? activeCategory.nameZh : activeCategory.nameEn}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {lang === 'zh' ? activeCategory.descZh : activeCategory.descEn}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.categoriesPage.popularTags}
              </p>
              <div className="flex flex-wrap gap-2">
                {activeCategory.popularTags.map((tag) => {
                  const active = filters.styleTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`min-h-[36px] px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {lang === 'zh'
                ? `订阅「${activeCategory.nameZh}」主题提示词邮件（支持每日 / 每周推送）`
                : `Subscribe to "${activeCategory.nameEn}" prompt digests (Daily or Weekly)`}
            </p>
            <NewsletterForm
              lang={lang}
              source="category"
              compact
              initialTopic={activeCategory.slug}
            />
          </div>
        </div>

        <FilterBar
          lang={lang}
          categories={categories}
          categoryCounts={categoryCounts}
          filters={filters}
          totalMatching={filteredCases.length}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onChange={onFilterChange}
          onReset={onResetFilters}
          hideCategories
        />

        <MasonryGallery
          lang={lang}
          cases={filteredCases}
          categories={categories}
          visibleLimit={visibleLimit}
          copiedId={copiedId}
          onSelectCase={onSelectCase}
          onCopyPrompt={onCopyPrompt}
          onLoadMore={onLoadMore}
          onResetFilters={onResetFilters}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2 max-w-2xl">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
          {t.categoriesPage.title}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {t.categoriesPage.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {categories.map((cat) => {
          const sampleCase =
            allPublishedCases.find((c) => c.categoryId === cat.id && Boolean(c.imageUrl)) ||
            allPublishedCases.find((c) => c.categoryId === cat.id);
          const count = categoryCounts.get(cat.id) || 0;
          const catTitle = lang === 'zh' ? cat.nameZh : cat.nameEn;

          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => onSelectCategorySlug(cat.slug)}
              className="group text-left bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer flex flex-col"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                {sampleCase ? (
                  <CaseArtwork
                    item={sampleCase}
                    alt={catTitle}
                    className="h-full aspect-auto transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full bg-zinc-100 dark:bg-zinc-800" />
                )}
              </div>

              <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono tabular-nums">
                      {String(cat.id).padStart(2, '0')}
                    </span>
                    <span className="font-mono tabular-nums">
                      {count.toLocaleString()} {t.categoriesPage.casesCount} ·{' '}
                      {t.categoriesPage.expectedShare} {cat.expectedShare}%
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50 group-hover:underline underline-offset-4">
                    {catTitle}
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {lang === 'zh' ? cat.descZh : cat.descEn}
                  </p>
                </div>

                <p className="pt-3 text-[11px] font-mono text-zinc-400 dark:text-zinc-500 truncate">
                  {cat.popularTags.map((tg) => `#${tg}`).join(' · ')}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
