import { useEffect, useState } from 'react';
import { Check, Copy, ArrowUpRight, Bookmark } from 'lucide-react';
import type { Category, Language, PromptCase } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';
import { formatReadablePromptPreview } from '../lib/promptPreview';
import { classifyPromptContent } from '../lib/promptContent';
import { CaseArtwork } from './CaseArtwork';

const MODEL_LABEL: Record<string, string> = {
  'nano-banana-3': 'Nano Banana 3',
  'nano-banana-pro': 'Nano Banana Pro',
  'nano-banana-2.1': 'Nano Banana 2.1',
  unknown: 'Nano Banana',
};

function useMasonryColumnCount(desktopCols: 4 | 5): number {
  const getCount = () => {
    if (typeof window === 'undefined') return desktopCols;
    if (window.innerWidth >= 1280) return desktopCols;
    if (window.innerWidth >= 1024) return 3;
    if (window.innerWidth >= 640) return 2;
    return 1;
  };

  const [count, setCount] = useState<number>(getCount);

  useEffect(() => {
    setCount(getCount());
    const onResize = () => setCount(getCount());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [desktopCols]);

  return count;
}

interface MasonryGalleryProps {
  lang: Language;
  cases: PromptCase[];
  categories: Category[];
  visibleLimit: number;
  copiedId: string | null;
  onSelectCase: (item: PromptCase) => void;
  onCopyPrompt: (item: PromptCase) => void;
  onLoadMore: () => void;
  onResetFilters: () => void;
  desktopCols?: 4 | 5;
  savedIds?: Set<string>;
  onToggleSave?: (caseId: string) => void;
  totalAvailableCount?: number;
}

export function MasonryGallery({
  lang,
  cases,
  categories,
  visibleLimit,
  copiedId,
  onSelectCase,
  onCopyPrompt,
  onLoadMore,
  onResetFilters,
  desktopCols = 5,
  savedIds,
  onToggleSave,
  totalAvailableCount,
}: MasonryGalleryProps) {
  const t = TRANSLATIONS[lang];
  const colCount = useMasonryColumnCount(desktopCols);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  if (cases.length === 0) {
    return (
      <div className="py-20 px-6 text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl">
        <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
          {t.card.emptyTitle}
        </h3>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          {t.card.emptyDesc}
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-6 min-h-[44px] px-5 text-sm font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl transition-colors cursor-pointer"
        >
          {t.card.emptyReset}
        </button>
      </div>
    );
  }

  const displayed = cases.slice(0, visibleLimit);
  const effectiveTotal = Math.max(cases.length, totalAvailableCount ?? cases.length);
  const hasMore = effectiveTotal > visibleLimit;

  // Row-major distribution so priority visual works span across all columns above the fold
  const columns: { item: PromptCase; index: number }[][] = Array.from(
    { length: colCount },
    () => [],
  );
  displayed.forEach((item, index) => {
    columns[index % colCount].push({ item, index });
  });

  const gridColsClass =
    colCount === 5
      ? 'grid-cols-5'
      : colCount === 4
        ? 'grid-cols-4'
        : colCount === 3
          ? 'grid-cols-3'
          : colCount === 2
            ? 'grid-cols-2'
            : 'grid-cols-1';

  return (
    <div className="space-y-8">
      <div
        data-testid="masonry-gallery"
        className={`grid ${gridColsClass} gap-4 sm:gap-5 items-start`}
      >
        {columns.map((col, colIdx) => (
          <div key={colIdx} className="space-y-4 sm:space-y-5 min-w-0">
            {col.map(({ item, index: idx }) => {
              const cat = categoryMap.get(item.categoryId);
              const title = lang === 'zh' ? item.titleZh : item.titleEn;
              const catName = cat ? (lang === 'zh' ? cat.nameZh : cat.nameEn) : '';
              const modelName = MODEL_LABEL[item.model] || item.model;
              const isCopied = copiedId === item.id;
              const isSaved = savedIds ? savedIds.has(item.id) : false;
              const previewText = formatReadablePromptPreview(
                item.promptText,
                lang === 'zh' ? item.promptZhSummary : undefined,
              );
              const contentMeta = classifyPromptContent(item.promptText);

              return (
                <article
                  key={item.id}
                  className="group gallery-card rounded-2xl overflow-hidden"
                >
                  {/* Artwork surface + Hover quick-copy & bookmark overlay */}
                  <div className="relative overflow-hidden">
                    <a
                      href={`/prompt/${encodeURIComponent(item.id)}`}
                      onClick={(e) => {
                        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                          e.preventDefault();
                          onSelectCase(item);
                        }
                      }}
                      aria-label={`${t.card.viewDetail}: ${title}`}
                      className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-950 dark:focus-visible:ring-[#F5C400]"
                    >
                      <CaseArtwork
                        item={item}
                        alt={title}
                        priority={idx < 5}
                        className="transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </a>

                    {onToggleSave && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSave(item.id);
                        }}
                        aria-label={
                          isSaved
                            ? lang === 'zh'
                              ? `取消收藏 ${title}`
                              : `Remove bookmark ${title}`
                            : lang === 'zh'
                              ? `收藏提示词 ${title}`
                              : `Bookmark prompt ${title}`
                        }
                        aria-pressed={isSaved}
                        className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-lg flex items-center justify-center transition-opacity cursor-pointer ${
                          isSaved
                            ? 'bg-zinc-950/90 text-[#F5C400] opacity-100'
                            : 'bg-zinc-950/65 text-white hover:bg-zinc-950 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100'
                        }`}
                      >
                        <Bookmark
                          className={`w-4 h-4 ${isSaved ? 'fill-[#F5C400]' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    )}

                    {/* Desktop hover scrim with quick Copy Prompt button */}
                    <div className="pointer-events-none hidden sm:flex absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/40 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 items-end justify-between p-3">
                      <span className="text-[11px] font-mono tabular-nums text-white/90">
                        {item.aspectRatio} · {item.resolution}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopyPrompt(item);
                        }}
                        aria-label={`${t.card.copyPrompt}: ${title}`}
                        className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          isCopied
                            ? 'bg-emerald-500 text-white'
                            : 'bg-[#F5C400] text-zinc-950 hover:bg-[#FFD014]'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t.card.copied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t.card.copyPrompt}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Clean unboxed editorial metadata (Zero-Pill Discipline + Touch-accessible quick copy) */}
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={`/prompt/${encodeURIComponent(item.id)}`}
                        onClick={(e) => {
                          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                            e.preventDefault();
                            onSelectCase(item);
                          }
                        }}
                        className="text-left font-medium text-sm text-zinc-950 dark:text-zinc-100 leading-snug line-clamp-2 hover:underline underline-offset-2 cursor-pointer"
                      >
                        {title}
                      </a>
                      <a
                        href={`/prompt/${encodeURIComponent(item.id)}`}
                        onClick={(e) => {
                          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                            e.preventDefault();
                            onSelectCase(item);
                          }
                        }}
                        aria-label={`${t.card.viewDetail} ${item.id}`}
                        className="w-8 h-8 -mr-1.5 -mt-1 inline-flex items-center justify-center text-zinc-400 dark:text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 shrink-0 cursor-pointer rounded-lg"
                      >
                        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                      </a>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                      {previewText}
                    </p>

                    <div className="pt-2 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800/80">
                      <div className="flex items-center gap-1.5 truncate min-w-0">
                        <span className="font-medium text-zinc-800 dark:text-zinc-200 shrink-0">
                          {modelName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{catName}</span>
                        {contentMeta.contentType === 'template' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="font-semibold text-amber-700 dark:text-[#F5C400] shrink-0"
                              title={
                                lang === 'zh'
                                  ? `含 ${contentMeta.placeholderCount} 个可替换变量`
                                  : `Contains ${contentMeta.placeholderCount} replaceable variable(s)`
                              }
                            >
                              {lang === 'zh' ? '模板' : 'Template'}
                            </span>
                          </>
                        )}
                        {contentMeta.contentType === 'structured_prompt' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                              JSON
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
                          {item.resolution}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCopyPrompt(item);
                          }}
                          aria-label={`${t.card.copyPrompt}: ${title}`}
                          title={isCopied ? t.card.copied : t.card.copyPrompt}
                          className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            isCopied
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-zinc-50 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-[#F5C400] hover:text-zinc-950 dark:hover:text-[#F5C400]'
                          }`}
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ))}
      </div>

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onLoadMore}
            className="btn-tactile min-h-[44px] px-6 text-sm font-semibold text-zinc-950 dark:text-zinc-100 bg-[var(--surface-card)] border border-zinc-300 dark:border-zinc-700 hover:border-zinc-950 dark:hover:border-[#F5C400] rounded-xl cursor-pointer"
          >
            {t.card.loadMore} ({(effectiveTotal - visibleLimit).toLocaleString()})
          </button>
        </div>
      )}
    </div>
  );
}
