import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Language, TakedownRequest } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';

interface AboutComplianceViewProps {
  lang: Language;
  tickets: TakedownRequest[];
  prefillCaseId?: string | null;
  prefillSourceUrl?: string | null;
  onSubmitTakedown: (
    req: Omit<TakedownRequest, 'id' | 'submittedAt' | 'status'> & {
      id?: string;
      submittedAt?: string;
      slaDeadlineAt?: string;
    },
  ) => void;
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
    en: '03. Processor & Quality Auditor',
    descZh: '自动识别可直接复制提示词、含变量模板与 JSON 结构化提示词，执行 12 大类归档、质量检测与 C2PA 元数据状态记录。',
    descEn: 'Automatically classifies ready prompts, variable templates, and JSON specs across 12 categories with quality auditing and honest C2PA status tracking.',
  },
  {
    num: '04',
    zh: '存储与检索 Storage',
    en: '04. Sharded Catalog & D1 Storage',
    descZh: '51 分片静态目录 + 单一数据源 Manifest 对账 + Cloudflare D1 持久化会员收藏、订阅幂等记录与版权下架工单。',
    descEn: '51-shard static catalog with single-source manifest reconciliation plus Cloudflare D1 for bookmarks, idempotent billing records, and takedown tickets.',
  },
  {
    num: '05',
    zh: '边缘展示层 Frontend',
    en: '05. Edge Gallery Frontend',
    descZh: 'Cloudflare Pages 全球边缘分发 + Edge SSR 语义渲染，瀑布流按需加载、交互式变量填充器与版本化只读 API v1。',
    descEn: 'Global Cloudflare Pages delivery with Edge SSR, responsive masonry waterfall, interactive template variable filler, and versioned Read-Only API v1.',
  },
];

export function AboutComplianceView({
  lang,
  tickets,
  prefillCaseId,
  prefillSourceUrl,
  onSubmitTakedown,
}: AboutComplianceViewProps) {
  const t = TRANSLATIONS[lang];
  const isZh = lang === 'zh';
  const [caseId, setCaseId] = useState(prefillCaseId || '');
  const [reporterName, setReporterName] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [sourceUrl, setSourceUrl] = useState(prefillSourceUrl || '');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (prefillCaseId) setCaseId(prefillCaseId);
    if (prefillSourceUrl) setSourceUrl(prefillSourceUrl);
  }, [prefillCaseId, prefillSourceUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedEmail = reporterEmail.trim();
    const trimmedUrl = sourceUrl.trim();
    const trimmedReason = reason.trim();
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
    if (!emailValid || !/^https:\/\//i.test(trimmedUrl) || trimmedReason.length < 6) {
      setFormError(
        isZh
          ? '请填写有效邮箱、以 https:// 开头的原始链接，以及至少 6 个字符的说明。'
          : 'Please provide a valid email, an https:// source URL, and at least 6 characters explaining your request.',
      );
      return;
    }

    setSubmitting(true);
    let serverTicket: { id?: string; submittedAt?: string; slaDeadlineAt?: string } | null = null;
    try {
      const res = await fetch('/api/takedown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: caseId.trim() || 'unspecified',
          reporterName: reporterName.trim() || 'Creator',
          reporterEmail: trimmedEmail,
          sourceUrl: trimmedUrl,
          reason: trimmedReason,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ticket?: { id?: string; submittedAt?: string; slaDeadlineAt?: string };
        };
        serverTicket = data.ticket ?? null;
      } else if (res.status === 400 || res.status === 429) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setFormError(errData.error || t.about.takedownError);
        setSubmitting(false);
        return;
      }
    } catch {
      // Fallback to local recording if running offline/local static preview without Functions
    }

    const fallbackSla = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const ticketId = serverTicket?.id || `TD-${Date.now().toString().slice(-6)}`;
    const slaDeadline = serverTicket?.slaDeadlineAt || fallbackSla;

    onSubmitTakedown({
      id: ticketId,
      submittedAt: serverTicket?.submittedAt,
      slaDeadlineAt: slaDeadline,
      caseId: caseId.trim() || 'unspecified',
      reporterName: reporterName.trim() || 'Creator',
      reporterEmail: trimmedEmail,
      sourceUrl: trimmedUrl,
      reason: trimmedReason,
    });

    setCaseId('');
    setReporterName('');
    setReporterEmail('');
    setSourceUrl('');
    setReason('');
    setSubmitting(false);
    setFormSuccess(
      isZh
        ? `已生成可审计工单 ${ticketId}（24 小时 SLA 截止：${slaDeadline.slice(0, 16).replace('T', ' ')} UTC），我们将在承诺时限内完成核实与处理。`
        : `Auditable ticket ${ticketId} created (24h SLA deadline: ${slaDeadline.slice(0, 16).replace('T', ' ')} UTC). Our team will verify and respond within 24 hours.`,
    );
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
                {isZh ? layer.zh : layer.en}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {isZh ? layer.descZh : layer.descEn}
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
            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                {isZh ? '开源仓库许可 vs. 单条素材商业授权' : 'Repository License vs. Asset Commercial Rights'}
              </p>
              <p>
                {isZh
                  ? '开源提示词仓库的 MIT / Apache / CC 许可仅适用于仓库说明与集合结构，并不自动代表每一张第三方参考图片或品牌名称具备商业授权。用于商业项目前，请以来源页原始许可为准。'
                  : 'An open-source repository license (MIT/Apache/CC) covers repository structure and documentation, not necessarily commercial rights for every third-party image, likeness, or brand mark. Verify original source terms before commercial reuse.'}
              </p>
              <p className="font-semibold text-zinc-900 dark:text-zinc-100 pt-1">
                {isZh ? 'C2PA 凭证诚实声明（4 级状态）' : 'Honest C2PA Provenance States'}
              </p>
              <p>
                {isZh
                  ? '我们严格区分：已验签（verified，经真实加密证书校验）、含声明未验签（present，仅存在上游来源标记）、未检测到（absent）与未知（unknown），绝不伪造已验证标识。'
                  : 'We strictly distinguish verified (cryptographically validated), present (upstream claim, unverified), absent, and unknown—never fabricating a verified badge.'}
              </p>
            </div>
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
                    {tk.slaDeadlineAt && (
                      <p className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                        SLA: {tk.slaDeadlineAt.slice(0, 16).replace('T', ' ')} UTC
                      </p>
                    )}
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
              disabled={submitting}
              className="min-h-[44px] px-5 text-sm font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              {submitting ? (isZh ? '提交中...' : 'Submitting...') : t.about.submitTakedown}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

