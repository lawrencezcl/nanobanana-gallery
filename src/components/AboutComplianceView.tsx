import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Language, TakedownRequest } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';

interface AboutComplianceViewProps {
  lang: Language;
  tickets: TakedownRequest[];
  onSubmitTakedown: (req: Omit<TakedownRequest, 'id' | 'submittedAt' | 'status'>) => void;
}

const ARCH_LAYERS = [
  {
    num: '01',
    zh: '采集层 Collector',
    en: '01. Collector Layer',
    descZh: '每 4 小时 GitHub Actions cron 驱动：混合拉取提示词库站（65%）、社媒公开流（25%）与 GitHub 开源仓库（10%），全局并发 ≤ 4 并遵守 robots.txt。',
    descEn: '4-hour GitHub Actions cron blending prompt directories (65%), public social RSS/APIs (25%), and open-source GitHub repositories (10%) with polite rate limiting.',
  },
  {
    num: '02',
    zh: '去重与闸门 Deduplicator',
    en: '02. Dual-Layer Deduplicator',
    descZh: '64-bit 图像感知哈希 pHash（汉明距离 ≤ 6）与 64-bit 文本 SimHash（距离 ≤ 3）双层去重；图近文异自动标记为变体 variant_of。',
    descEn: '64-bit perceptual image pHash (Hamming ≤ 6) paired with 64-bit prompt SimHash (distance ≤ 3); visual-only overlaps are preserved as variant_of.',
  },
  {
    num: '03',
    zh: 'AI 分类与处理 Processor',
    en: '03. Processor & Gemini Classifier',
    descZh: 'WebP 多档缩略图转码、Gemini Flash 模型自动归入 12 大类与风格标签、提示词质量打分及 C2PA / SynthID 元数据提取。',
    descEn: 'Multi-size WebP rendering, server-side Gemini classification into 12 categories and style tags, prompt quality scoring, and C2PA / SynthID provenance parsing.',
  },
  {
    num: '04',
    zh: '存储与检索 Storage',
    en: '04. Storage & Full-Text Search',
    descZh: '对象存储冷热分层 + PostgreSQL（pg_trgm 索引）+ 中英文全文检索，支持每日全量备份与 90 天冷数据归档。',
    descEn: 'Tiered object storage, PostgreSQL schema with pg_trgm trigram indexes, bilingual full-text search, and automated daily snapshots.',
  },
  {
    num: '05',
    zh: '边缘展示层 Frontend',
    en: '05. Edge Gallery Frontend',
    descZh: 'Cloudflare Pages 全球边缘分发，瀑布流按需加载、一键复制提示词、提示词结构可视化与运营审核管理台。',
    descEn: 'Global Cloudflare Pages delivery with responsive masonry waterfall, one-click prompt copy, interactive prompt anatomy, and operations console.',
  },
];

export function AboutComplianceView({
  lang,
  tickets,
  onSubmitTakedown,
}: AboutComplianceViewProps) {
  const t = TRANSLATIONS[lang];
  const [caseId, setCaseId] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail.trim());
    if (!emailValid || sourceUrl.trim().length < 8 || reason.trim().length < 6) {
      setFormError(t.about.takedownError);
      return;
    }

    onSubmitTakedown({
      caseId: caseId.trim() || 'unspecified',
      reporterName: reporterName.trim() || 'Creator',
      reporterEmail: reporterEmail.trim(),
      sourceUrl: sourceUrl.trim(),
      reason: reason.trim(),
    });

    setCaseId('');
    setReporterName('');
    setReporterEmail('');
    setSourceUrl('');
    setReason('');
    setFormSuccess(t.about.takedownSuccess);
  };

  return (
    <div className="space-y-12 max-w-5xl">
      <div className="space-y-2 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
          {t.about.title}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
          {t.about.subtitle}
        </p>
      </div>

      {/* Architecture Overview */}
      <section className="space-y-5">
        <h2 className="font-display text-xl font-semibold text-zinc-950 dark:text-zinc-50">
          {t.about.archTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {ARCH_LAYERS.map((layer) => (
            <div
              key={layer.num}
              className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2"
            >
              <p className="font-mono tabular-nums text-xs text-zinc-400 dark:text-zinc-500">
                {layer.num}
              </p>
              <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {lang === 'zh' ? layer.zh : layer.en}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {lang === 'zh' ? layer.descZh : layer.descEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Compliance & Takedown 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-5 space-y-5">
          <div className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
            <div className="flex items-center gap-2 text-zinc-950 dark:text-zinc-50 font-semibold text-sm">
              <ShieldCheck className="w-4 h-4 dark:text-[#F5C400]" aria-hidden="true" />
              <h2>{t.about.complianceTitle}</h2>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {t.about.disclaimerBody}
            </p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed pt-2 border-t border-zinc-100 dark:border-zinc-800">
              {t.about.c2paBody}
            </p>
          </div>

          {tickets.length > 0 && (
            <div className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
              <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {t.about.recentTickets}
              </h3>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                {tickets.map((tk) => (
                  <li key={tk.id} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="text-zinc-900 dark:text-zinc-100 font-medium">{tk.id}</span>
                      <span className="text-emerald-700 dark:text-emerald-400">{tk.status}</span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-400 truncate">
                      {tk.caseId} · {tk.reason}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="lg:col-span-7 p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              {t.about.takedownTitle}
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{t.about.takedownDesc}</p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="td-case"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  {t.about.fieldCaseId}
                </label>
                <input
                  id="td-case"
                  type="text"
                  value={caseId}
                  onChange={(e) => setCaseId(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-zinc-900 dark:focus:border-[#F5C400]"
                />
              </div>
              <div>
                <label
                  htmlFor="td-name"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  {t.about.fieldName}
                </label>
                <input
                  id="td-name"
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-zinc-900 dark:focus:border-[#F5C400]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="td-email"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  {t.about.fieldEmail} *
                </label>
                <input
                  id="td-email"
                  type="email"
                  required
                  value={reporterEmail}
                  onChange={(e) => setReporterEmail(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-zinc-900 dark:focus:border-[#F5C400]"
                />
              </div>
              <div>
                <label
                  htmlFor="td-url"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  {t.about.fieldUrl} *
                </label>
                <input
                  id="td-url"
                  type="url"
                  required
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 px-3 text-sm bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-zinc-900 dark:focus:border-[#F5C400]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="td-reason"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                {t.about.fieldReason} *
              </label>
              <textarea
                id="td-reason"
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full p-3 text-sm bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-zinc-900 dark:focus:border-[#F5C400]"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                {formError}
              </p>
            )}

            {formSuccess && (
              <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {formSuccess}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-5 text-sm font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl transition-colors cursor-pointer"
            >
              {t.about.submitTakedown}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
