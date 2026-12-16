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
import { classifyPromptContent, fillPromptPlaceholders } from '../lib/promptContent';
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
  onReportTakedown?: (item: PromptCase) => void;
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
  onReportTakedown,
}: CaseDetailModalProps) {
  const t = TRANSLATIONS[lang];
  const isZh = lang === 'zh';
  const [showAnatomy, setShowAnatomy] = useState(true);
  const [focusedKind, setFocusedKind] = useState<AnatomyKind | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [filledCopied, setFilledCopied] = useState(false);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);

  const navPool = navigationList && navigationList.length > 0 ? navigationList : allCases;
  const currentIdx = item ? navPool.findIndex((c) => c.id === item.id) : -1;
  const prevItem = currentIdx > 0 ? navPool[currentIdx - 1] : null;
  const nextItem =
    currentIdx >= 0 && currentIdx < navPool.length - 1 ? navPool[currentIdx + 1] : null;

  useEffect(() => {
    setLinkCopied(false);
    setFocusedKind(null);
    setVariableValues({});
    setFilledCopied(false);
    setManualCopyText(null);
  }, [item?.id]);

  // Funnel: each opened detail counts as a prompt_view (D1 session-grouped).
  useEffect(() => {
    if (item) track('prompt_view', { id: item.id, model: item.model });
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
  const contentMeta = classifyPromptContent(item.promptText);
  const filledResult = fillPromptPlaceholders(item.promptText, variableValues);
  const segments = parsePromptAnatomy(item.promptText);
  const composition = computeAnatomyComposition(segments);
  const similarCases = findSimilarCases(item, allCases, 4);

  const shareLinks = buildSocialShareUrls(
    item.id,
    title,
    item.imageUrl,
    typeof window !== 'undefined' ? window.location.origin : 'https://bananagallery.art',
  );

  const copyTextWithFallback = async (textToCopy: string, onSuccess: () => void) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        setManualCopyText(null);
        onSuccess();
        return;
      }
      setManualCopyText(textToCopy);
    } catch {
      setManualCopyText(textToCopy);
    }
  };

  const handleCopyFilled = () => {
    void copyTextWithFallback(filledResult.text, () => {
      setFilledCopied(true);
      track('copy_prompt', { id: item.id, mode: 'filled_template', filledCount: filledResult.filledCount });
      window.setTimeout(() => setFilledCopied(false), 1800);
    });
  };

  // Funnel: copy -> outbound "generate the same" deep link with UTM attribution.
  const generateTarget = `https://gemini.google.com/app?utm_source=bananagallery&utm_medium=prompt_detail&utm_campaign=generate_same&ref=${encodeURIComponent(item.id)}`;
  const handleGenerateClick = () => {
    track('outbound_click', { id: item.id, target: 'gemini', model: item.model });
  };

  const handleCopyPermalink = () => {
    void copyTextWithFallback(shareLinks.permalink, () => {
      setLinkCopied(true);
      track('share', { channel: 'copy_link', id: item.id });
      onShareLink?.(item);
      window.setTimeout(() => setLinkCopied(false), 1800);
    });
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

              {/* Content Type Notice: Variable Template or Structured JSON Validation */}
              {contentMeta.contentType === 'template' && (
                <div
                  data-testid="template-variable-panel"
                  className="p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                      {isZh
                        ? `变量模板 · 使用前请替换 ${contentMeta.placeholderCount} 个占位符`
                        : `Template Prompt · Replace ${contentMeta.placeholderCount} variable(s) before generating`}
                    </p>
                    {filledResult.filledCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setVariableValues({})}
                        className="text-[11px] font-medium text-amber-800 dark:text-amber-300 underline underline-offset-2 cursor-pointer"
                      >
                        {isZh ? '清空' : 'Clear'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {contentMeta.placeholders.slice(0, 8).map((token) => (
                      <label key={token} className="block space-y-1">
                        <span className="block text-[11px] font-mono text-amber-900 dark:text-amber-200 truncate">
                          {token}
                        </span>
                        <input
                          type="text"
                          value={variableValues[token] || ''}
                          onChange={(e) =>
                            setVariableValues((prev) => ({ ...prev, [token]: e.target.value }))
                          }
                          placeholder={isZh ? `输入 ${token} 替换内容...` : `Value for ${token}...`}
                          className="w-full h-9 px-2.5 text-xs bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-amber-300/80 dark:border-amber-500/30 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-[#F5C400]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {contentMeta.contentType === 'structured_prompt' && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 text-xs">
                  <span className="font-semibold text-sky-900 dark:text-sky-200">
                    {isZh ? '结构化 JSON 提示词' : 'Structured JSON Prompt'}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      contentMeta.jsonValid
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {contentMeta.jsonValid
                      ? isZh
                        ? 'JSON 校验通过'
                        : 'Valid JSON'
                      : isZh
                        ? '原始 JSON 片段（建议校对引号）'
                        : 'Raw JSON snippet (check syntax)'}
                  </span>
                </div>
              )}

              <div className="p-4 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-xl text-sm leading-7 text-zinc-900 dark:text-zinc-100 break-words">
                {contentMeta.contentType === 'structured_prompt' && contentMeta.formattedJson ? (
                  <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed overflow-x-auto">
                    {contentMeta.formattedJson}
                  </pre>
                ) : filledResult.filledCount > 0 ? (
                  <p className="whitespace-pre-wrap">{filledResult.text}</p>
                ) : showAnatomy ? (
                  <p className="space-x-1 whitespace-pre-wrap">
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
                  <p className="whitespace-pre-wrap">{item.promptText}</p>
                )}
              </div>

              {/* Diagram Design: Proportional Prompt Composition Bar + Click-to-Spotlight Legend */}
              {showAnatomy &&
                contentMeta.contentType !== 'structured_prompt' &&
                composition.length > 0 && (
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

              {/* Primary Copy CTA(s): Dual path when template variables are filled */}
              {contentMeta.contentType === 'template' && filledResult.filledCount > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="copy-filled-prompt"
                    onClick={handleCopyFilled}
                    className={`btn-tactile min-h-[44px] py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                      filledCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950'
                    }`}
                  >
                    {filledCopied ? (
                      <>
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>{isZh ? '已复制填充版' : 'Copied Filled'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        <span>{isZh ? '复制已填写版本' : 'Copy Filled Prompt'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopyPrompt(item)}
                    className={`btn-tactile min-h-[44px] py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center justify-center gap-2 cursor-pointer ${
                      isCopied
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-[#F5C400]'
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
                        <span>{isZh ? '复制原始模板' : 'Copy Raw Template'}</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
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
                      <span>
                        {contentMeta.contentType === 'template'
                          ? isZh
                            ? '复制原始模板'
                            : 'Copy Raw Template'
                          : t.detail.copyPrompt}
                      </span>
                    </>
                  )}
                </button>
              )}

              {/* Manual selection fallback when Clipboard API is restricted */}
              {manualCopyText && (
                <div className="space-y-1">
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    {isZh
                      ? '浏览器限制自动剪贴板，请手动全选复制：'
                      : 'Clipboard access restricted — select and copy below:'}
                  </p>
                  <textarea
                    readOnly
                    rows={3}
                    value={manualCopyText}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full p-2 text-xs font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg"
                  />
                </div>
              )}

              {/* Generate-the-same outbound CTA (funnel: copy -> outbound_click) */}
              <div className="flex items-center gap-2 pt-1">
                <a
                  href={generateTarget}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="generate-same-cta"
                  onClick={handleGenerateClick}
                  className="min-h-[38px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:border-zinc-900 dark:hover:border-[#F5C400] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>{isZh ? '去 Gemini 生成同款' : 'Generate this in Gemini'}</span>
                </a>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                  {isZh ? '复制后粘贴即可出图' : 'Paste the copied prompt to render'}
                </span>
              </div>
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
                    {item.width && item.height
                      ? `${item.width} × ${item.height} (${item.resolution || (isZh ? '未提供' : 'Not provided')})`
                      : isZh
                        ? '未提供'
                        : 'Not provided'}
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
                    {item.phash || (isZh ? '未提供' : 'Not provided')}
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

            {/* Source Attribution, Honest C2PA Status & Direct Takedown Link */}
            <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-zinc-500 dark:text-zinc-400">{t.detail.sourceTitle}</p>
                  <p className="font-medium text-zinc-950 dark:text-zinc-100 mt-0.5 truncate">
                    {item.source.siteName || (isZh ? '未提供来源' : 'Source not provided')} · @
                    {item.source.author || (isZh ? '未提供作者' : 'Unknown author')}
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

              <div className="p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    className="w-4 h-4 text-zinc-700 dark:text-[#F5C400] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.c2paStatus === 'verified'
                        ? isZh
                          ? 'C2PA 凭证：已核验 (Verified)'
                          : 'C2PA Provenance: Verified'
                        : item.hasC2pa || item.c2paStatus === 'present'
                          ? isZh
                            ? 'C2PA 凭证：来源声明含标记（未独立验签）'
                            : 'C2PA Provenance: Present / Unverified Claim'
                          : isZh
                            ? 'C2PA 凭证：未检测到 / 未知'
                            : 'C2PA Provenance: Absent / Unknown'}
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      {isZh
                        ? '开源仓库许可不等同于单张图片的商用授权；图片与提示词权利独立归属原作者。'
                        : 'Open-source repo license does not grant commercial rights to individual images; prompt and artwork rights remain with original authors.'}
                    </p>
                  </div>
                </div>
                <div className="pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {isZh ? '发现版权问题或需撤稿？' : 'Rights concern or attribution issue?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (onReportTakedown) {
                        onReportTakedown(item);
                      }
                    }}
                    className="text-[11px] font-semibold text-zinc-900 dark:text-[#F5C400] underline underline-offset-2 hover:opacity-80 whitespace-nowrap cursor-pointer"
                  >
                    {isZh ? '版权反馈 / 申请下架' : 'Report / Takedown'}
                  </button>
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
