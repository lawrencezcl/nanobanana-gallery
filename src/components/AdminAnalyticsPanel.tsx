import { useEffect, useState } from 'react';
import { Pencil, TrendingUp } from 'lucide-react';
import type { Category, Language, PromptCase } from '../types/case';
import type { AdminAnalyticsSummary } from '../lib/adminAnalytics';
import { CaseArtwork } from './CaseArtwork';

interface AdminAnalyticsPanelProps {
  lang: Language;
  analytics: AdminAnalyticsSummary;
  categoryById: Map<number, Category>;
  onEditCase: (item: PromptCase) => void;
  adminToken?: string | null;
}

const BAR_COLORS = ['bg-zinc-950', 'bg-[#EAB308]', 'bg-zinc-500', 'bg-zinc-300'];

/** Live human funnel from D1 /api/admin/funnel (session-attributed, bot-excluded). */
interface FunnelRow {
  stage: string;
  label: string;
  sessions: number;
  pctOfFirst: number;
}

function HumanFunnelCard({ lang, token }: { lang: Language; token?: string | null }) {
  const isZh = lang === 'zh';
  const [rows, setRows] = useState<FunnelRow[] | null>(null);
  const [sessions, setSessions] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/admin/funnel?days=14', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { funnel?: FunnelRow[]; sessions?: number }) => {
        if (!alive) return;
        setRows(d.funnel ?? []);
        setSessions(d.sessions ?? 0);
      })
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [token]);

  const maxSessions = Math.max(1, ...(rows ?? []).map((r) => r.sessions));

  return (
    <section className="p-5 bg-white border border-zinc-200 rounded-xl space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-zinc-950">
          {isZh ? '真人漏斗（近 14 天 · 按会话）' : 'Human Funnel (14d · by session)'}
        </h2>
        <span className="text-xs text-zinc-500">
          {isZh ? `${sessions} 个真人会话` : `${sessions} human sessions`}
        </span>
      </div>
      {err && (
        <p className="text-xs text-amber-700">
          {isZh ? `漏斗数据不可用（${err}）——需绑定 D1 或登录。` : `Funnel unavailable (${err}).`}
        </p>
      )}
      {rows === null && !err && <p className="text-xs text-zinc-400">{isZh ? '加载中…' : 'Loading…'}</p>}
      {rows && rows.length === 0 && (
        <p className="text-xs text-zinc-400">
          {isZh ? '暂无真人事件（埋点 2026-12-16 上线，需积累）。' : 'No human events yet.'}
        </p>
      )}
      <div className="space-y-2">
        {(rows ?? []).map((row, i) => (
          <div key={row.stage} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700">
                {i + 1}. {row.label}
              </span>
              <span className="font-mono tabular-nums text-zinc-500">
                {row.sessions.toLocaleString()} · {row.pctOfFirst}%
              </span>
            </div>
            <div className="h-2.5 bg-zinc-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${BAR_COLORS[i % BAR_COLORS.length]}`}
                style={{ width: `${Math.max(2, (row.sessions / maxSessions) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AdminAnalyticsPanel({
  lang,
  analytics,
  categoryById,
  onEditCase,
  adminToken,
}: AdminAnalyticsPanelProps) {
  const isZh = lang === 'zh';

  const maxSyncVal = Math.max(
    1,
    ...analytics.syncSeries.map((pt) => Math.max(pt.accepted, pt.duplicates)),
  );

  return (
    <div className="space-y-6">
      {/* Live human funnel (D1 usage_events, session-attributed) */}
      <HumanFunnelCard lang={lang} token={adminToken} />

      {/* Operational Engagement & Quality Metric Strip */}
      <div className="bg-white border border-zinc-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200">
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-medium text-zinc-500">
            {isZh ? '累计浏览 / 复制转化' : 'Total Views / Copy Rate'}
          </p>
          <p className="font-mono tabular-nums text-lg font-bold text-zinc-950">
            {analytics.totalViews.toLocaleString()}{' '}
            <span className="text-xs font-medium text-emerald-700">
              ({analytics.copyConversionPct}%)
            </span>
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-medium text-zinc-500">
            {isZh ? '累计提示词复制次数' : 'Total Prompt Copies'}
          </p>
          <p className="font-mono tabular-nums text-lg font-bold text-zinc-950">
            {analytics.totalCopies.toLocaleString()}
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-medium text-zinc-500">
            {isZh ? '全库平均质量评分' : 'Mean Prompt Quality'}
          </p>
          <p className="font-mono tabular-nums text-lg font-bold text-zinc-950">
            {analytics.avgQualityScore}{' '}
            <span className="text-xs font-normal text-zinc-500">/ 100</span>
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-medium text-zinc-500">
            {isZh ? 'C2PA 内容凭证覆盖率' : 'C2PA Credential Coverage'}
          </p>
          <p className="font-mono tabular-nums text-lg font-bold text-zinc-950">
            {analytics.c2paCoveragePct}%{' '}
            <span className="text-xs font-normal text-zinc-500">
              ({analytics.c2paVerifiedCount.toLocaleString()})
            </span>
          </p>
        </div>
      </div>

      {/* Charts Row: Sync Ingestion SVG Bar Chart + Model/Resolution/Language Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Sync Ingestion & Deduplication SVG Chart */}
        <section className="lg:col-span-7 p-5 bg-white border border-zinc-200 rounded-xl flex flex-col justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-950">
                {isZh ? '采集吞吐与双层去重趋势' : 'Ingestion Throughput & Dedup Trend'}
              </h2>
              <p className="text-xs text-zinc-500">
                {isZh
                  ? '对比近期同步批次中通过质量闸门入库数与双层去重拦截数（对数/比例直观展示）。'
                  : 'Accepted vs. deduplicated volume across recent sync pipeline batches.'}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-zinc-950 inline-block" aria-hidden="true" />
                {isZh ? '入库新增' : 'Accepted'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#F5C400] inline-block" aria-hidden="true" />
                {isZh ? '去重拦截' : 'Deduplicated'}
              </span>
            </div>
          </div>

          {analytics.syncSeries.length === 0 ? (
            <p className="text-xs text-zinc-400 py-10 text-center">
              {isZh ? '暂无采集历史批次' : 'No sync batches recorded yet.'}
            </p>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 640 210"
                className="w-full h-[210px] min-w-[440px]"
                role="img"
                aria-label={isZh ? '采集吞吐柱状图' : 'Sync ingestion bar chart'}
              >
                {/* Horizontal hairline grid */}
                {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
                  const y = 170 - pct * 145;
                  return (
                    <g key={pct}>
                      <line
                        x1="44"
                        y1={y}
                        x2="628"
                        y2={y}
                        stroke="#E4E4E7"
                        strokeWidth="1"
                        strokeDasharray={pct === 0 ? undefined : '3 3'}
                      />
                      <text
                        x="38"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-zinc-400 text-[10px] font-mono"
                      >
                        {Math.round(maxSyncVal * pct) >= 1000
                          ? `${(Math.round(maxSyncVal * pct) / 1000).toFixed(1)}k`
                          : Math.round(maxSyncVal * pct)}
                      </text>
                    </g>
                  );
                })}

                {analytics.syncSeries.map((pt, idx) => {
                  const slotW = (628 - 54) / Math.max(1, analytics.syncSeries.length);
                  const baseX = 54 + idx * slotW + slotW * 0.18;
                  const barW = Math.min(22, Math.max(10, slotW * 0.28));
                  const hAcc = Math.max(3, (pt.accepted / maxSyncVal) * 145);
                  const hDup = Math.max(3, (pt.duplicates / maxSyncVal) * 145);
                  return (
                    <g key={pt.runId}>
                      <rect
                        x={baseX}
                        y={170 - hAcc}
                        width={barW}
                        height={hAcc}
                        rx="3"
                        fill="#09090B"
                      >
                        <title>{`${pt.runId} Accepted: ${pt.accepted.toLocaleString()}`}</title>
                      </rect>
                      <rect
                        x={baseX + barW + 4}
                        y={170 - hDup}
                        width={barW}
                        height={hDup}
                        rx="3"
                        fill="#F5C400"
                      >
                        <title>{`${pt.runId} Deduplicated: ${pt.duplicates.toLocaleString()}`}</title>
                      </rect>
                      <text
                        x={baseX + barW + 2}
                        y="190"
                        textAnchor="middle"
                        className="fill-zinc-500 text-[9px] font-mono"
                      >
                        {pt.shortLabel.slice(0, 11)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </section>

        {/* Right: Model Generation, Resolution & Language Breakdown */}
        <section className="lg:col-span-5 p-5 bg-white border border-zinc-200 rounded-xl space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-950">
              {isZh ? '模型代际与规格构成' : 'Model, Resolution & Language Mix'}
            </h2>
            <p className="text-xs text-zinc-500">
              {isZh
                ? `基于全库 ${analytics.totalCases.toLocaleString()} 条样本实时聚合。`
                : `Live aggregation across ${analytics.totalCases.toLocaleString()} indexed cases.`}
            </p>
          </div>

          {/* Model Generation Stacked Bar */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-700">
              {isZh ? '模型版本占比' : 'Model Distribution'}
            </p>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-zinc-100">
              {analytics.modelBreakdown.map((slice, i) => (
                <div
                  key={slice.key}
                  className={BAR_COLORS[i % BAR_COLORS.length]}
                  style={{ width: `${Math.max(2, slice.sharePct)}%` }}
                  title={`${slice.label}: ${slice.count.toLocaleString()} (${slice.sharePct}%)`}
                />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-1.5 pt-1">
              {analytics.modelBreakdown.map((slice, i) => (
                <div key={slice.key} className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-zinc-700">
                    <span
                      className={`w-2 h-2 rounded-xs ${BAR_COLORS[i % BAR_COLORS.length]}`}
                      aria-hidden="true"
                    />
                    {slice.label}
                  </span>
                  <span className="font-mono tabular-nums text-zinc-900">
                    {slice.count.toLocaleString()}{' '}
                    <span className="text-zinc-400">({slice.sharePct}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Resolution & Prompt Language Mini Grids */}
          <div className="grid grid-cols-2 gap-4 pt-3 border-t border-zinc-100">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-zinc-500">
                {isZh ? '分辨率规格' : 'Resolution Tiers'}
              </p>
              {analytics.resolutionBreakdown.map((s) => (
                <div key={s.key} className="flex items-center justify-between text-xs">
                  <span className="font-mono text-zinc-800">{s.label}</span>
                  <span className="font-mono tabular-nums text-zinc-500">{s.sharePct}%</span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-zinc-500">
                {isZh ? '提示词语种' : 'Prompt Languages'}
              </p>
              {analytics.languageBreakdown.map((s) => (
                <div key={s.key} className="flex items-center justify-between text-xs">
                  <span className="text-zinc-700 truncate pr-2">{s.label}</span>
                  <span className="font-mono tabular-nums text-zinc-500">{s.sharePct}%</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Top Performing Prompts Leaderboard */}
      <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-zinc-900" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-zinc-950">
              {isZh ? '高复用率热门提示词排行 (Top 8)' : 'Top Performing Prompts Leaderboard'}
            </h2>
          </div>
          <span className="text-xs font-mono text-zinc-400">
            {isZh ? '按复制转化加权排序' : 'Ranked by copy-weighted engagement'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                <th className="py-2.5 px-4 font-medium w-10">#</th>
                <th className="py-2.5 px-3 font-medium">{isZh ? '案例作品' : 'Artwork'}</th>
                <th className="py-2.5 px-3 font-medium">{isZh ? '分类' : 'Category'}</th>
                <th className="py-2.5 px-3 font-medium text-right">{isZh ? '质量分' : 'Quality'}</th>
                <th className="py-2.5 px-3 font-medium text-right">{isZh ? '浏览量' : 'Views'}</th>
                <th className="py-2.5 px-3 font-medium text-right">{isZh ? '复制次数' : 'Copies'}</th>
                <th className="py-2.5 px-4 font-medium text-right">{isZh ? '快捷操作' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {analytics.topPrompts.map((item, idx) => {
                const title = isZh ? item.titleZh : item.titleEn;
                const cat = categoryById.get(item.categoryId);
                return (
                  <tr key={item.id} className="hover:bg-zinc-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400 font-semibold">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 px-3 max-w-sm">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-md overflow-hidden border border-zinc-200 shrink-0 bg-zinc-100">
                          <CaseArtwork item={item} alt={title} className="w-full h-full aspect-square" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-950 truncate">{title}</p>
                          <p className="text-[11px] font-mono text-zinc-400 truncate">
                            {item.id} · {item.model}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600 whitespace-nowrap">
                      {cat ? (isZh ? cat.nameZh : cat.nameEn) : item.categoryId}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-700">
                      {item.qualityScore}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-600">
                      {item.views.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-zinc-950">
                      {item.copies.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEditCase(item)}
                        className="h-7 px-2.5 text-[11px] font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>{isZh ? '编辑' : 'Edit'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
