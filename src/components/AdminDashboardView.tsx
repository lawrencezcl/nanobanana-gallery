import { useState } from 'react';
import { RefreshCw, CheckCircle2, Archive, AlertTriangle } from 'lucide-react';
import type { Category, Language, PromptCase, SyncRun } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';
import {
  computeCategoryDistribution,
  computeLibraryMetrics,
} from '../lib/searchAndFilter';
import { CaseArtwork } from './CaseArtwork';

interface AdminDashboardViewProps {
  lang: Language;
  cases: PromptCase[];
  categories: Category[];
  syncRuns: SyncRun[];
  onRunIncrementalSync: () => {
    added: number;
    variants: number;
    duplicates: number;
    filtered: number;
  };
  onApproveCase: (caseId: string) => void;
  onRejectCase: (caseId: string) => void;
  onUpdateCategory: (caseId: string, categoryId: number) => void;
  onBatchRecategorize: (tag: string, targetCategoryId: number) => number;
}

export function AdminDashboardView({
  lang,
  cases,
  categories,
  syncRuns,
  onRunIncrementalSync,
  onApproveCase,
  onRejectCase,
  onUpdateCategory,
  onBatchRecategorize,
}: AdminDashboardViewProps) {
  const t = TRANSLATIONS[lang];
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [batchTag, setBatchTag] = useState('');
  const [batchTargetCat, setBatchTargetCat] = useState<number>(categories[0]?.id ?? 1);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const metrics = computeLibraryMetrics(cases, syncRuns);
  const distribution = computeCategoryDistribution(cases, categories);
  const pendingCases = cases.filter((c) => c.status === 'pending');

  const handleRunSync = () => {
    const res = onRunIncrementalSync();
    setSyncNotice(
      lang === 'zh'
        ? `${t.admin.syncResultPrefix} 新增 ${res.added} 条、变体 ${res.variants} 条入待审队列；双层去重拦截 ${res.duplicates} 条、质量闸门过滤 ${res.filtered} 条。`
        : `${t.admin.syncResultPrefix} ${res.added} new + ${res.variants} variant queued for review; ${res.duplicates} duplicates skipped, ${res.filtered} filtered by quality gate.`,
    );
  };

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = batchTag.trim().replace(/^#/, '');
    if (!cleaned) return;
    const count = onBatchRecategorize(cleaned, batchTargetCat);
    setBatchNotice(`${t.admin.batchResult} ${count}`);
    setBatchTag('');
  };

  return (
    <div className="space-y-8">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-zinc-200">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-950 text-balance">
            {t.admin.title}
          </h1>
          <p className="text-sm text-zinc-600">{t.admin.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleRunSync}
          className="px-4 py-2.5 text-sm font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>{t.admin.runSyncNow}</span>
        </button>
      </div>

      {syncNotice && (
        <div
          role="status"
          className="p-4 bg-white border border-zinc-300 rounded-xl text-sm text-zinc-900 flex items-center justify-between gap-4"
        >
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="text-xs text-zinc-500 hover:text-zinc-950 underline cursor-pointer"
          >
            {lang === 'zh' ? '关闭' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* 4-Column KPI Row (tabular-nums, single elevation) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-zinc-200 rounded-xl space-y-1">
          <p className="text-xs text-zinc-500">{t.admin.kpiPublished}</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-zinc-950">
            {metrics.publishedCount.toLocaleString()}
          </p>
          <p className="text-xs font-mono tabular-nums text-zinc-500">
            {t.admin.kpiPending}: {metrics.pendingCount.toLocaleString()}
          </p>
        </div>

        <div className="p-5 bg-white border border-zinc-200 rounded-xl space-y-1">
          <p className="text-xs text-zinc-500">{t.admin.kpiCoverage}</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-zinc-950">
            {metrics.promptCoveragePct}%
          </p>
          <p className="text-xs text-zinc-500">
            {lang === 'zh' ? '目标 ≥ 99.5%' : 'Target ≥ 99.5%'}
          </p>
        </div>

        <div className="p-5 bg-white border border-zinc-200 rounded-xl space-y-1">
          <p className="text-xs text-zinc-500">{t.admin.kpiSuccess}</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700">
            {metrics.avgSyncSuccessPct}%
          </p>
          <p className="text-xs font-mono tabular-nums text-zinc-500">
            {metrics.totalCollectedRuns} {lang === 'zh' ? '轮记录' : 'runs logged'}
          </p>
        </div>

        <div className="p-5 bg-white border border-zinc-200 rounded-xl space-y-1">
          <p className="text-xs text-zinc-500">{t.admin.kpiDedup}</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-zinc-950">
            {metrics.duplicateRatePct}%
          </p>
          <p className="text-xs text-zinc-500">
            {lang === 'zh' ? 'pHash ≤ 6 · SimHash ≤ 3' : 'pHash ≤ 6 · SimHash ≤ 3'}
          </p>
        </div>
      </div>

      {/* Pending Moderation Queue */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-zinc-950">
            {t.admin.queueTitle}{' '}
            <span className="font-mono tabular-nums text-zinc-500 text-base">
              ({pendingCases.length})
            </span>
          </h2>
          <p className="text-xs text-zinc-500">{t.admin.queueDesc}</p>
        </div>

        {pendingCases.length === 0 ? (
          <div className="p-8 bg-white border border-zinc-200 rounded-xl text-center text-sm text-zinc-500">
            {t.admin.queueEmpty}
          </div>
        ) : (
          <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200">
            {pendingCases.map((item) => {
              const title = lang === 'zh' ? item.titleZh : item.titleEn;
              return (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center gap-4"
                >
                  <div className="w-28 shrink-0 rounded-lg overflow-hidden border border-zinc-200">
                    <CaseArtwork item={item} alt={title} className="aspect-[4/3]" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 flex-wrap">
                      <span className="font-mono tabular-nums text-zinc-800">{item.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.model}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.source.siteName}</span>
                      {item.variantOf && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-amber-700">
                            variant_of: {item.variantOf}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-medium text-sm text-zinc-950">{title}</h3>
                    <p className="text-xs text-zinc-600 line-clamp-2">{item.promptText}</p>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full lg:w-auto shrink-0">
                    <label htmlFor={`cat-${item.id}`} className="sr-only">
                      {t.admin.changeCategory}
                    </label>
                    <select
                      id={`cat-${item.id}`}
                      value={item.categoryId}
                      onChange={(e) => onUpdateCategory(item.id, Number(e.target.value))}
                      className="h-9 px-2.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:border-zinc-900"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {lang === 'zh' ? cat.nameZh : cat.nameEn}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => onApproveCase(item.id)}
                      aria-label={`${t.admin.approve}: ${title}`}
                      className="h-9 px-3.5 text-xs font-semibold text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#F5C400]" aria-hidden="true" />
                      <span>{t.admin.approve}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRejectCase(item.id)}
                      aria-label={`${t.admin.reject}: ${title}`}
                      className="h-9 px-3 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.admin.reject}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4-Hour Sync Pipeline Runs Table */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-zinc-950">
            {t.admin.syncRunsTitle}
          </h2>
          <p className="text-xs text-zinc-500">{t.admin.syncRunsDesc}</p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-zinc-500 bg-zinc-50/70">
                <th className="py-3 px-4 font-medium">{t.admin.colRunId}</th>
                <th className="py-3 px-4 font-medium">{t.admin.colTrigger}</th>
                <th className="py-3 px-4 font-medium">{t.admin.colSources}</th>
                <th className="py-3 px-4 font-medium text-right">{t.admin.colNewVar}</th>
                <th className="py-3 px-4 font-medium text-right">{t.admin.colDupFilt}</th>
                <th className="py-3 px-4 font-medium text-right">{t.admin.colRate}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {syncRuns.map((run) => (
                <tr key={run.id} className="hover:bg-zinc-50/70">
                  <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-900 whitespace-nowrap">
                    <div>{run.id}</div>
                    <div className="text-[11px] text-zinc-400">
                      {run.startedAt.replace('T', ' ').slice(0, 16)} UTC
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-zinc-700 whitespace-nowrap">
                    {run.trigger}
                  </td>
                  <td className="py-3.5 px-4 text-zinc-600">
                    <div className="space-y-0.5">
                      {run.sourceStats.map((s) => (
                        <div key={s.source} className="truncate max-w-xs">
                          <span className="text-zinc-900">{s.source}</span>{' '}
                          <span className="font-mono tabular-nums text-zinc-400">
                            (+{s.accepted.toLocaleString()} / dup {s.duplicates.toLocaleString()})
                          </span>
                        </div>
                      ))}
                      {run.errorTop.length > 0 && (
                        <div className="text-[11px] text-amber-700 truncate max-w-md">
                          {run.errorTop[0]}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-zinc-950">
                    +{run.casesNew.toLocaleString()} / {run.casesVariant}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-zinc-600">
                    {run.casesDup.toLocaleString()} / {run.casesFiltered}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-emerald-700">
                    {run.successRate}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 2-Column Split: 12-Category Balance Monitor + Batch Re-Categorize */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 p-5 bg-white border border-zinc-200 rounded-xl space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-zinc-950">
              {t.admin.balanceTitle}
            </h2>
            <p className="text-xs text-zinc-500">{t.admin.balanceDesc}</p>
          </div>

          <div className="space-y-3">
            {distribution.map((row) => (
              <div key={row.category.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-zinc-900">
                      {lang === 'zh' ? row.category.nameZh : row.category.nameEn}
                    </span>
                    {row.overweight && (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        {t.admin.overweightAlert}
                      </span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-zinc-600">
                    {row.count.toLocaleString()} ({row.actualShare}% / target {row.expectedShare}%)
                  </span>
                </div>
                <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      row.overweight ? 'bg-amber-500' : 'bg-zinc-900'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(2, row.actualShare * 2.5))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 p-5 bg-white border border-zinc-200 rounded-xl space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-zinc-950">
              {t.admin.batchTitle}
            </h2>
            <p className="text-xs text-zinc-500">{t.admin.batchDesc}</p>
          </div>

          <form onSubmit={handleBatchSubmit} className="space-y-3">
            <div>
              <label htmlFor="batch-tag-input" className="block text-xs font-medium text-zinc-700 mb-1">
                {lang === 'zh' ? '风格标签' : 'Style Tag'}
              </label>
              <input
                id="batch-tag-input"
                type="text"
                value={batchTag}
                onChange={(e) => setBatchTag(e.target.value)}
                placeholder={t.admin.batchTagPlaceholder}
                className="w-full h-10 px-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label htmlFor="batch-cat-select" className="block text-xs font-medium text-zinc-700 mb-1">
                {t.admin.changeCategory}
              </label>
              <select
                id="batch-cat-select"
                value={batchTargetCat}
                onChange={(e) => setBatchTargetCat(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {lang === 'zh' ? cat.nameZh : cat.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="w-full h-10 px-4 text-xs font-semibold text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            >
              {t.admin.batchApply}
            </button>

            {batchNotice && (
              <p role="status" className="text-xs font-medium text-emerald-700">
                {batchNotice}
              </p>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
