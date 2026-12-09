import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  ShieldCheck,
  Layers,
  X,
  Bookmark,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { Category, Language, PromptCase } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';
import { parsePromptAnatomy, type AnatomyKind } from '../lib/promptAnatomy';
import { findSimilarCases } from '../lib/searchAndFilter';
import { CaseArtwork } from './CaseArtwork';

const ANATOMY_COLORS: Record<AnatomyKind, string> = {
  subject: 'bg-amber-100/90 text-amber-950 border-b-2 border-amber-500',
  scene: 'bg-sky-100/80 text-sky-950 border-b-2 border-sky-500',
  style: 'bg-violet-100/80 text-violet-950 border-b-2 border-violet-500',
  camera: 'bg-emerald-100/80 text-emerald-950 border-b-2 border-emerald-500',
  lighting: 'bg-orange-100/80 text-orange-950 border-b-2 border-orange-500',
  typography: 'bg-rose-100/80 text-rose-950 border-b-2 border-rose-500',
  other: 'text-zinc-800',
};

const MODEL_LABEL: Record<string, string> = {
  'nano-banana-3': 'Nano Banana 3',
  'nano-banana-pro': 'Nano Banana Pro',
  'nano-banana-2.1': 'Nano Banana 2.1',
  unknown: 'Nano Banana',
};

interface CaseDetailModalProps {
  lang: Language;
  item: PromptCase | null;
  allCases: PromptCase[];
  navigationList?: PromptCase[];
  categories: Category[];
  copiedId: string | null;
  isSaved?: boolean;
  onToggleSave?: (caseId: string) => void;
  onClose: () => void;
  onCopyPrompt: (item: PromptCase) => void;
  onSelectCase: (item: PromptCase) => void;
  onSelectTag: (tag: string) => void;
}

export function CaseDetailModal({
  lang,
  item,
  allCases,
  navigationList,
  categories,
  copiedId,
  isSaved = false,
  onToggleSave,
  onClose,
  onCopyPrompt,
  onSelectCase,
  onSelectTag,
}: CaseDetailModalProps) {
  const t = TRANSLATIONS[lang];
  const [showAnatomy, setShowAnatomy] = useState(true);

  const navPool = navigationList && navigationList.length > 0 ? navigationList : allCases;
  const currentIdx = item ? navPool.findIndex((c) => c.id === item.id) : -1;
  const prevItem = currentIdx > 0 ? navPool[currentIdx - 1] : null;
  const nextItem =
    currentIdx >= 0 && currentIdx < navPool.length - 1 ? navPool[currentIdx + 1] : null;

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && prevItem) onSelectCase(prevItem);
      if (e.key === 'ArrowRight' && nextItem) onSelectCase(nextItem);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose, prevItem, nextItem, onSelectCase]);

  if (!item) return null;

  const title = lang === 'zh' ? item.titleZh : item.titleEn;
  const cat = categories.find((c) => c.id === item.categoryId);
  const catName = cat ? (lang === 'zh' ? cat.nameZh : cat.nameEn) : '';
  const isCopied = copiedId === item.id;
  const segments = parsePromptAnatomy(item.promptText);
  const similarCases = findSimilarCases(item, allCases, 4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-detail-title"
      className="fixed inset-0 z-50 bg-zinc-950/80 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl bg-white rounded-2xl border border-zinc-200 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 flex items-center gap-2 flex-wrap">
              <span className="font-mono tabular-nums">{item.id}</span>
              <span aria-hidden="true">·</span>
              <span>{catName}</span>
              <span aria-hidden="true">·</span>
              <span>{MODEL_LABEL[item.model] || item.model}</span>
              {currentIdx >= 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    {currentIdx + 1} / {navPool.length.toLocaleString()}
                  </span>
                </>
              )}
              {item.isSvgLayered && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-zinc-900 font-medium">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.card.svgLayered}
                  </span>
                </>
              )}
            </p>
            <h2
              id="case-detail-title"
              className="font-display text-lg sm:text-xl font-bold text-zinc-950 mt-0.5 truncate"
            >
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {prevItem && (
              <button
                type="button"
                onClick={() => onSelectCase(prevItem)}
                aria-label={lang === 'zh' ? '上一条案例 (←)' : 'Previous artwork (←)'}
                title={lang === 'zh' ? '上一条 (←)' : 'Previous (←)'}
                className="p-2 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {nextItem && (
              <button
                type="button"
                onClick={() => onSelectCase(nextItem)}
                aria-label={lang === 'zh' ? '下一条案例 (→)' : 'Next artwork (→)'}
                title={lang === 'zh' ? '下一条 (→)' : 'Next (→)'}
                className="p-2 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(item.id)}
                aria-pressed={isSaved}
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-zinc-950 text-[#F5C400] border-zinc-950'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <Bookmark
                  className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#F5C400]' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {isSaved ? (lang === 'zh' ? '已收藏' : 'Saved') : lang === 'zh' ? '收藏' : 'Save'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.detail.close}
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: High-res Artwork Viewer */}
          <div className="lg:col-span-7 bg-zinc-950 p-4 sm:p-8 flex items-center justify-center">
            <div className="w-full max-w-xl rounded-xl overflow-hidden shadow-2xl">
              <CaseArtwork item={item} alt={title} priority />
            </div>
          </div>

          {/* Right: Prompt Copy CTA, Prompt Anatomy, Metadata, Source & C2PA */}
          <div className="lg:col-span-5 p-5 sm:p-6 space-y-6 border-t lg:border-t-0 lg:border-l border-zinc-200 max-h-[82vh] lg:overflow-y-auto">
            {item.variantOf && (
              <p className="text-xs text-zinc-600 bg-zinc-100 px-3 py-2 rounded-lg">
                {t.detail.variantNote}:{' '}
                <span className="font-mono font-semibold text-zinc-950">{item.variantOf}</span>
              </p>
            )}

            {/* Prompt Box + Primary Copy CTA */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-zinc-500">{t.detail.promptLabel}</h3>
                <button
                  type="button"
                  onClick={() => setShowAnatomy((v) => !v)}
                  aria-pressed={showAnatomy}
                  className="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
                >
                  {t.detail.anatomyToggle}: {showAnatomy ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl text-sm leading-7 text-zinc-900">
                {showAnatomy ? (
                  <p className="space-x-1">
                    {segments.map((seg, i) => (
                      <span
                        key={i}
                        className={`inline px-1 py-0.5 rounded-xs ${ANATOMY_COLORS[seg.kind]}`}
                      >
                        {seg.text}
                      </span>
                    ))}
                  </p>
                ) : (
                  <p>{item.promptText}</p>
                )}
              </div>

              {showAnatomy && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-zinc-600">
                  {(['subject', 'scene', 'style', 'camera', 'lighting', 'typography'] as AnatomyKind[]).map(
                    (kind) => (
                      <span key={kind} className="inline-flex items-center gap-1">
                        <span
                          className={`inline-block w-2.5 h-2.5 rounded-xs ${ANATOMY_COLORS[kind]}`}
                          aria-hidden="true"
                        />
                        {t.detail.anatomyLegend[kind]}
                      </span>
                    ),
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => onCopyPrompt(item)}
                className={`w-full py-3 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isCopied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{t.detail.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>{t.detail.copyPrompt}</span>
                  </>
                )}
              </button>
            </div>

            {/* Interactive Style Tags */}
            <div className="flex flex-wrap gap-2">
              {item.styleTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    onSelectTag(tag);
                    onClose();
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>

            {/* Technical Specs Grid */}
            <div className="space-y-2.5 pt-4 border-t border-zinc-200">
              <h3 className="text-xs font-semibold text-zinc-500">{t.detail.specsTitle}</h3>
              <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                <div>
                  <dt className="text-zinc-500">{t.detail.model}</dt>
                  <dd className="font-medium text-zinc-950 mt-0.5">
                    {MODEL_LABEL[item.model] || item.model}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">{t.detail.resolution}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 mt-0.5">
                    {item.width} × {item.height} ({item.resolution})
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">{t.detail.quality}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 mt-0.5">
                    {item.qualityScore} / 100
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">{t.detail.phash}</dt>
                  <dd className="font-mono tabular-nums text-zinc-700 mt-0.5">{item.phash}</dd>
                </div>
                <div>
                  <dt className="text-zinc-500">{t.detail.views}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 mt-0.5">
                    {item.views.toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">{t.detail.copies}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 mt-0.5">
                    {item.copies.toLocaleString()}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Source Attribution & C2PA Compliance */}
            <div className="space-y-3 pt-4 border-t border-zinc-200 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-zinc-500">{t.detail.sourceTitle}</p>
                  <p className="font-medium text-zinc-950 mt-0.5">
                    {item.source.siteName} · @{item.source.author}
                  </p>
                </div>
                <a
                  href={item.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-zinc-900 font-medium underline underline-offset-4 hover:text-zinc-600 whitespace-nowrap"
                >
                  <span>{t.detail.openSource}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-zinc-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-zinc-900">
                    {item.hasC2pa ? t.detail.c2paVerified : t.detail.c2paPending}
                  </p>
                  <p className="text-zinc-500 leading-relaxed">{t.detail.c2paDesc}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Similar Cases Strip */}
        {similarCases.length > 0 && (
          <div className="p-5 sm:p-6 border-t border-zinc-200 bg-[#FAFAFA]">
            <h3 className="font-display text-sm font-semibold text-zinc-950 mb-4">
              {t.detail.similarTitle}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {similarCases.map((sim) => {
                const simTitle = lang === 'zh' ? sim.titleZh : sim.titleEn;
                return (
                  <button
                    key={sim.id}
                    type="button"
                    onClick={() => onSelectCase(sim)}
                    className="group text-left bg-white border border-zinc-200 rounded-xl overflow-hidden cursor-pointer hover:border-zinc-400 transition-colors"
                  >
                    <div className="aspect-[4/3] overflow-hidden">
                      <CaseArtwork item={sim} alt={simTitle} className="h-full aspect-auto" />
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-medium text-zinc-900 line-clamp-1 group-hover:underline">
                        {simTitle}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                        {MODEL_LABEL[sim.model] || sim.model} · {sim.resolution}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
