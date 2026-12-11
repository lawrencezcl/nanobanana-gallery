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
  Link2,
} from 'lucide-react';
import type { Category, Language, PromptCase } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';
import {
  computeAnatomyComposition,
  parsePromptAnatomy,
  type AnatomyKind,
} from '../lib/promptAnatomy';
import { findSimilarCases } from '../lib/searchAndFilter';
import { buildSocialShareUrls } from '../lib/growthLogic';
import { track } from '../lib/track';
import { CaseArtwork } from './CaseArtwork';
import { NewsletterForm } from './NewsletterForm';

const ANATOMY_BAR_BG: Record<AnatomyKind, string> = {
  subject: 'bg-amber-500',
  scene: 'bg-sky-500',
  style: 'bg-violet-500',
  camera: 'bg-emerald-500',
  lighting: 'bg-orange-500',
  typography: 'bg-rose-500',
  other: 'bg-zinc-400 dark:bg-zinc-600',
};

const ANATOMY_COLORS: Record<AnatomyKind, string> = {
  subject:
    'bg-amber-100/90 dark:bg-amber-500/20 text-amber-950 dark:text-amber-200 border-b-2 border-amber-500',
  scene:
    'bg-sky-100/80 dark:bg-sky-500/20 text-sky-950 dark:text-sky-200 border-b-2 border-sky-500',
  style:
    'bg-violet-100/80 dark:bg-violet-500/20 text-violet-950 dark:text-violet-200 border-b-2 border-violet-500',
  camera:
    'bg-emerald-100/80 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-200 border-b-2 border-emerald-500',
  lighting:
    'bg-orange-100/80 dark:bg-orange-500/20 text-orange-950 dark:text-orange-200 border-b-2 border-orange-500',
  typography:
    'bg-rose-100/80 dark:bg-rose-500/20 text-rose-950 dark:text-rose-200 border-b-2 border-rose-500',
  other: 'text-zinc-800 dark:text-zinc-200',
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
  onShareLink?: (item: PromptCase) => void;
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
  onShareLink,
  onClose,
  onCopyPrompt,
  onSelectCase,
  onSelectTag,
}: CaseDetailModalProps) {
  const t = TRANSLATIONS[lang];
  const isZh = lang === 'zh';
  const [showAnatomy, setShowAnatomy] = useState(true);
  const [focusedKind, setFocusedKind] = useState<AnatomyKind | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const navPool = navigationList && navigationList.length > 0 ? navigationList : allCases;
  const currentIdx = item ? navPool.findIndex((c) => c.id === item.id) : -1;
  const prevItem = currentIdx > 0 ? navPool[currentIdx - 1] : null;
  const nextItem =
    currentIdx >= 0 && currentIdx < navPool.length - 1 ? navPool[currentIdx + 1] : null;

  useEffect(() => {
    setLinkCopied(false);
    setFocusedKind(null);
  }, [item?.id]);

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

  const title = isZh ? item.titleZh : item.titleEn;
  const cat = categories.find((c) => c.id === item.categoryId);
  const catName = cat ? (isZh ? cat.nameZh : cat.nameEn) : '';
  const isCopied = copiedId === item.id;
  const segments = parsePromptAnatomy(item.promptText);
  const composition = computeAnatomyComposition(segments);
  const similarCases = findSimilarCases(item, allCases, 4);

  const shareLinks = buildSocialShareUrls(
    item.id,
    title,
    item.imageUrl,
    typeof window !== 'undefined' ? window.location.origin : 'https://bananagallery.art',
  );

  const handleCopyPermalink = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareLinks.permalink).catch(() => {});
    }
    setLinkCopied(true);
    track('share', { channel: 'copy_link', id: item.id });
    onShareLink?.(item);
    window.setTimeout(() => setLinkCopied(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-detail-title"
      className="fixed inset-0 z-50 bg-zinc-950/80 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
      onClick={onClose}
    >
      <div
        className="modal-enter w-full max-w-6xl bg-[var(--surface-card)] rounded-2xl border border-[var(--border-hairline)] shadow-[var(--shadow-modal)] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2 flex-wrap">
              <span className="font-mono tabular-nums">{item.id}</span>
              <span aria-hidden="true">·</span>
              <span>{catName}</span>
              <span aria-hidden="true">·</span>
              <span>{MODEL_LABEL[item.model] || item.model}</span>
              {currentIdx >= 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
                    {currentIdx + 1} / {navPool.length.toLocaleString()}
                  </span>
                </>
              )}
              {item.isSvgLayered && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100 font-medium">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.card.svgLayered}
                  </span>
                </>
              )}
            </p>
            <h2
              id="case-detail-title"
              className="font-display text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 truncate"
            >
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {prevItem && (
              <button
                type="button"
                onClick={() => onSelectCase(prevItem)}
                aria-label={isZh ? '上一条案例 (←)' : 'Previous artwork (←)'}
                title={isZh ? '上一条 (←)' : 'Previous (←)'}
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {nextItem && (
              <button
                type="button"
                onClick={() => onSelectCase(nextItem)}
                aria-label={isZh ? '下一条案例 (→)' : 'Next artwork (→)'}
                title={isZh ? '下一条 (→)' : 'Next (→)'}
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyPermalink}
              aria-label={isZh ? '复制作品分享链接' : 'Copy shareable prompt permalink'}
              className={`h-10 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                linkCopied
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500'
              }`}
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {linkCopied
                  ? isZh
                    ? '已复制链接'
                    : 'Link Copied'
                  : isZh
                    ? '分享链接'
                    : 'Share'}
              </span>
            </button>
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(item.id)}
                aria-pressed={isSaved}
                className={`h-10 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-zinc-950 dark:bg-[#F5C400] text-[#F5C400] dark:text-zinc-950 border-zinc-950 dark:border-[#F5C400]'
                    : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500'
                }`}
              >
                <Bookmark
                  className={`w-3.5 h-3.5 ${
                    isSaved ? 'fill-[#F5C400] dark:fill-zinc-950' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {isSaved ? (isZh ? '已收藏' : 'Saved') : isZh ? '收藏' : 'Save'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.detail.close}
              className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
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
          <div className="lg:col-span-5 p-5 sm:p-6 space-y-6 border-t lg:border-t-0 lg:border-l border-zinc-200 dark:border-zinc-800 max-h-[82vh] lg:overflow-y-auto">
            {item.variantOf && (
              <p className="text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-3 py-2 rounded-lg">
                {t.detail.variantNote}:{' '}
                <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50">
                  {item.variantOf}
                </span>
              </p>
            )}

            {/* Prompt Box + Primary Copy CTA */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {t.detail.promptLabel}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAnatomy((v) => !v)}
                  aria-pressed={showAnatomy}
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {t.detail.anatomyToggle}: {showAnatomy ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="p-4 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-xl text-sm leading-7 text-zinc-900 dark:text-zinc-100 break-words">
                {showAnatomy ? (
                  <p className="space-x-1">
                    {segments.map((seg, i) => {
                      const dimmed = focusedKind !== null && seg.kind !== focusedKind;
                      return (
                        <span
                          key={i}
                          className={`inline px-1 py-0.5 rounded-xs transition-opacity duration-150 ${ANATOMY_COLORS[seg.kind]} ${
                            dimmed ? 'opacity-25' : 'opacity-100'
                          }`}
                        >
                          {seg.text}
                        </span>
                      );
                    })}
                  </p>
                ) : (
                  <p>{item.promptText}</p>
                )}
              </div>

              {/* Diagram Design: Proportional Prompt Composition Bar + Click-to-Spotlight Legend */}
              {showAnatomy && composition.length > 0 && (
                <div className="space-y-2" data-testid="prompt-composition-bar">
                  <div
                    className="h-2 w-full rounded-full overflow-hidden flex gap-0.5 bg-zinc-200/80 dark:bg-zinc-800"
                    aria-label={isZh ? '提示词结构占比条' : 'Prompt structure composition bar'}
                  >
                    {composition.map((share) => {
                      const isDim = focusedKind !== null && focusedKind !== share.kind;
                      return (
                        <button
                          key={share.kind}
                          type="button"
                          onClick={() =>
                            setFocusedKind((prev) => (prev === share.kind ? null : share.kind))
                          }
                          style={{ width: `${share.percent}%` }}
                          aria-label={`${t.detail.anatomyLegend[share.kind]} ${share.percent}%`}
                          title={`${t.detail.anatomyLegend[share.kind]} · ${share.percent}%`}
                          className={`h-full transition-opacity duration-150 cursor-pointer ${ANATOMY_BAR_BG[share.kind]} ${
                            isDim ? 'opacity-30' : 'opacity-100'
                          }`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                    {composition.map((share) => {
                      const active = focusedKind === share.kind;
                      return (
                        <button
                          key={share.kind}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setFocusedKind((prev) => (prev === share.kind ? null : share.kind))
                          }
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                            active
                              ? 'bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 font-semibold'
                              : 'hover:text-zinc-950 dark:hover:text-zinc-100'
                          }`}
                        >
                          <span
                            className={`inline-block w-2 h-2 rounded-xs ${ANATOMY_BAR_BG[share.kind]}`}
                            aria-hidden="true"
                          />
                          <span>{t.detail.anatomyLegend[share.kind]}</span>
                          <span className="font-mono tabular-nums opacity-75">
                            {share.percent}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => onCopyPrompt(item)}
                className={`btn-tactile w-full min-h-[44px] py-3 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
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
                  className="min-h-[32px] px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-md transition-colors cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>

            {/* Technical Specs Grid */}
            <div className="space-y-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {t.detail.specsTitle}
              </h3>
              <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">{t.detail.model}</dt>
                  <dd className="font-medium text-zinc-950 dark:text-zinc-100 mt-0.5">
                    {MODEL_LABEL[item.model] || item.model}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">{t.detail.resolution}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 dark:text-zinc-100 mt-0.5">
                    {item.width} × {item.height} ({item.resolution})
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">{t.detail.quality}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 dark:text-zinc-100 mt-0.5">
                    {item.qualityScore} / 100
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">{t.detail.phash}</dt>
                  <dd className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300 mt-0.5">
                    {item.phash}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">{t.detail.views}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 dark:text-zinc-100 mt-0.5">
                    {item.views.toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500 dark:text-zinc-400">{t.detail.copies}</dt>
                  <dd className="font-mono tabular-nums text-zinc-950 dark:text-zinc-100 mt-0.5">
                    {item.copies.toLocaleString()}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Source Attribution & C2PA Compliance */}
            <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-zinc-500 dark:text-zinc-400">{t.detail.sourceTitle}</p>
                  <p className="font-medium text-zinc-950 dark:text-zinc-100 mt-0.5 truncate">
                    {item.source.siteName} · @{item.source.author}
                  </p>
                </div>
                <a
                  href={item.source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100 font-medium underline underline-offset-4 hover:text-zinc-600 dark:hover:text-[#F5C400] whitespace-nowrap shrink-0"
                >
                  <span>{t.detail.openSource}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl flex items-start gap-2.5">
                <ShieldCheck
                  className="w-4 h-4 text-zinc-700 dark:text-[#F5C400] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {item.hasC2pa ? t.detail.c2paVerified : t.detail.c2paPending}
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {t.detail.c2paDesc}
                  </p>
                </div>
              </div>
              {/* Social Share Bar (Copy Link, X, Pinterest, Weibo) */}
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {isZh ? '分享此提示词卡片' : 'Share this prompt'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPermalink}
                    className="min-h-[34px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-zinc-900 dark:hover:border-[#F5C400] transition-colors cursor-pointer"
                  >
                    {linkCopied ? (isZh ? '已复制链接' : 'Copied') : isZh ? '复制链接' : 'Copy Link'}
                  </button>
                  <a
                    href={shareLinks.xUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => track('share', { channel: 'x', id: item.id })}
                    className="min-h-[34px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-zinc-900 dark:hover:border-[#F5C400] inline-flex items-center transition-colors"
                  >
                    X / Twitter
                  </a>
                  <a
                    href={shareLinks.pinterestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => track('share', { channel: 'pinterest', id: item.id })}
                    className="min-h-[34px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-zinc-900 dark:hover:border-[#F5C400] inline-flex items-center transition-colors"
                  >
                    Pinterest
                  </a>
                  <a
                    href={shareLinks.weiboUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => track('share', { channel: 'weibo', id: item.id })}
                    className="min-h-[34px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-zinc-900 dark:hover:border-[#F5C400] inline-flex items-center transition-colors"
                  >
                    {isZh ? '微博' : 'Weibo'}
                  </a>
                </div>
              </div>

              {/* Embedded Weekly Prompt Digest Signup */}
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {isZh
                    ? '喜欢这条提示词？每周收 10 条精选'
                    : 'Like this prompt? Get 10 curated prompts every week'}
                </p>
                <NewsletterForm lang={lang} source="modal" compact />
              </div>
            </div>
          </div>
        </div>

        {/* Similar Cases Strip (Crawlable <a href="/prompt/..."> links) */}
        {similarCases.length > 0 && (
          <div className="p-5 sm:p-6 border-t border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-zinc-950">
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-100 mb-4">
              {t.detail.similarTitle}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {similarCases.map((sim) => {
                const simTitle = isZh ? sim.titleZh : sim.titleEn;
                return (
                  <a
                    key={sim.id}
                    href={`/prompt/${encodeURIComponent(sim.id)}`}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                        e.preventDefault();
                        onSelectCase(sim);
                      }
                    }}
                    className="group text-left bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                  >
                    <div className="aspect-[4/3] overflow-hidden">
                      <CaseArtwork item={sim} alt={simTitle} className="h-full aspect-auto" />
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 line-clamp-1 group-hover:underline">
                        {simTitle}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {MODEL_LABEL[sim.model] || sim.model} · {sim.resolution}
                      </p>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
