import { useState } from 'react';
import {
  Bookmark,
  Download,
  LogOut,
  Crown,
  Check,
  RefreshCw,
  ArrowUpRight,
  Lock,
} from 'lucide-react';
import type { Language, PromptCase } from '../types/case';
import { getPlanEntitlements } from '../lib/growthLogic';
import {
  downloadPromptPack,
  requestBatchExport,
  syncMemberBookmarks,
  type MemberUser,
} from '../lib/growthApi';
import { track } from '../lib/track';

interface AccountViewProps {
  lang: Language;
  memberUser: MemberUser;
  memberToken: string | null;
  savedIds: Set<string>;
  allCases: PromptCase[];
  onSelectCase: (item: PromptCase) => void;
  onSyncBookmarksComplete: (mergedIds: string[]) => void;
  onNavigatePricing: () => void;
  onLogout: () => void;
}

export function AccountView({
  lang,
  memberUser,
  memberToken,
  savedIds,
  allCases,
  onSelectCase,
  onSyncBookmarksComplete,
  onNavigatePricing,
  onLogout,
}: AccountViewProps) {
  const isZh = lang === 'zh';
  const entitlements = getPlanEntitlements(memberUser.plan);
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);
  const [packDownloading, setPackDownloading] = useState<'csv' | 'json' | null>(null);
  const hasPromptPack = Boolean(memberUser.promptPackPurchasedAt);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const savedCases = allCases.filter((c) => savedIds.has(c.id));
  const exportSource = savedCases.length > 0 ? savedCases : allCases.slice(0, 50);

  const handleCloudSync = async () => {
    setSyncing(true);
    setFeedback(null);
    const merged = Array.from(new Set([...Array.from(savedIds), ...(memberUser.bookmarks || [])]));
    const res = await syncMemberBookmarks(merged, memberToken);
    setSyncing(false);
    if (!res.ok || !res.bookmarks) {
      setFeedback({
        type: 'err',
        text: res.error || (isZh ? '云端同步失败' : 'Cloud bookmark sync failed.'),
      });
      return;
    }
    onSyncBookmarksComplete(res.bookmarks);
    setFeedback({
      type: 'ok',
      text: isZh
        ? `已将 ${res.bookmarks.length} 条收藏同步至云端账户。`
        : `Synced ${res.bookmarks.length} bookmarks to your cloud account.`,
    });
  };

  const handleExport = async (format: 'csv' | 'json') => {
    setExporting(format);
    setFeedback(null);
    track('export_prompts', { format, count: exportSource.length, plan: memberUser.plan });

    const payloadItems = exportSource.slice(0, Math.max(50, entitlements.maxExportRows || 50)).map((c) => ({
      id: c.id,
      titleZh: c.titleZh,
      titleEn: c.titleEn,
      model: c.model,
      aspectRatio: c.aspectRatio,
      resolution: c.resolution,
      promptText: c.promptText,
      imageUrl: c.imageUrl,
    }));

    const res = await requestBatchExport({ format, items: payloadItems }, memberToken);
    setExporting(null);

    if (!res.ok || !res.blob || !res.filename) {
      setFeedback({
        type: 'err',
        text: res.upgradeRequired
          ? isZh
            ? '批量 CSV / JSON 导出为 Pro 及 Studio 会员专属权益，请先升级方案。'
            : 'Batch CSV / JSON export is a Pro & Studio feature. Upgrade to unlock.'
          : res.error || (isZh ? '导出失败' : 'Export failed.'),
      });
      return;
    }

    const blobUrl = URL.createObjectURL(res.blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = res.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(blobUrl);

    setFeedback({
      type: 'ok',
      text: isZh
        ? `已成功导出 ${payloadItems.length} 条提示词（${format.toUpperCase()}）。`
        : `Exported ${payloadItems.length} prompts as ${format.toUpperCase()}.`,
    });
  };

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-8 space-y-8" data-testid="member-account-view">
      {/* Member Identity & Plan Header */}
      <section className="p-6 sm:p-7 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-zinc-950 dark:text-[#F5C400]">
              <Crown className="w-4 h-4" aria-hidden="true" />
              {memberUser.plan.toUpperCase()} PLAN
            </span>
            {memberUser.planExpiresAt && (
              <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                · {isZh ? '有效期至 ' : 'Valid through '}
                {memberUser.planExpiresAt.slice(0, 10)}
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50 truncate">
            {memberUser.email}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isZh
              ? `云端收藏额度：${entitlements.maxBookmarks === null ? '无限制' : `${entitlements.maxBookmarks} 条`} · API 月额度：${entitlements.apiMonthlyQuota.toLocaleString()} 次`
              : `Cloud bookmarks: ${entitlements.maxBookmarks === null ? 'Unlimited' : entitlements.maxBookmarks} · API quota: ${entitlements.apiMonthlyQuota.toLocaleString()}/mo`}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {memberUser.plan === 'free' && (
            <button
              type="button"
              onClick={onNavigatePricing}
              className="btn-tactile min-h-[42px] px-4 rounded-xl bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              {isZh ? '升级 Pro' : 'Upgrade to Pro'}
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-zinc-950 dark:hover:border-zinc-400 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isZh ? '退出登录' : 'Sign Out'}</span>
          </button>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-xl border text-xs sm:text-sm flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-950 dark:text-amber-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Batch Export Panel (Pro / Studio server-enforced entitlement) */}
      <section className="p-6 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <Download className="w-4 h-4 text-[#EAB308]" aria-hidden="true" />
              <span>{isZh ? '批量提示词导出（CSV / JSON）' : 'Batch Prompt Export (CSV / JSON)'}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {savedCases.length > 0
                ? isZh
                  ? `将导出您的 ${savedCases.length} 条已收藏提示词（带 UTF-8 BOM 与直达链接）。`
                  : `Exports your ${savedCases.length} bookmarked prompts with UTF-8 BOM and permalinks.`
                : isZh
                  ? '暂无收藏记录时将默认导出前 50 条精选提示词样本。'
                  : 'Defaults to top 50 curated prompts when your bookmark list is empty.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('csv')}
              data-testid="account-export-csv"
              className="min-h-[40px] px-4 rounded-xl bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {!entitlements.canBatchExport && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{exporting === 'csv' ? '...' : 'Export CSV'}</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport('json')}
              data-testid="account-export-json"
              className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs font-semibold hover:border-zinc-950 dark:hover:border-[#F5C400] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {!entitlements.canBatchExport && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{exporting === 'json' ? '...' : 'Export JSON'}</span>
            </button>
          </div>
        </div>
      </section>

      <section className="p-6 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <Download className="w-4 h-4 text-[#EAB308]" aria-hidden="true" />
              <span>{isZh ? '精选提示词包' : 'Curated Prompt Pack'}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {hasPromptPack
                ? isZh
                  ? '已解锁 Top 500 商业棚拍、科幻与电影感提示词，可立即下载 JSON 或 CSV。'
                  : 'Unlocked: Top 500 Commercial Studio, Sci-Fi & Cinematic Prompts. Download JSON or CSV instantly.'
                : isZh
                  ? '一次性 $15 购买后即可下载精选提示词包。'
                  : 'Purchase the $15 one-time pack to unlock the curated download.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasPromptPack ? (
              <>
                <button
                  type="button"
                  disabled={packDownloading !== null}
                  onClick={async () => {
                    setPackDownloading('json');
                    const res = await downloadPromptPack('json', memberToken);
                    setPackDownloading(null);
                    if (!res.ok || !res.blob || !res.filename) {
                      setFeedback({ type: 'err', text: res.error || (isZh ? '下载失败' : 'Download failed.') });
                      return;
                    }
                    const blobUrl = URL.createObjectURL(res.blob);
                    const anchor = document.createElement('a');
                    anchor.href = blobUrl;
                    anchor.download = res.filename;
                    document.body.appendChild(anchor);
                    anchor.click();
                    anchor.remove();
                    URL.revokeObjectURL(blobUrl);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {packDownloading === 'json' ? '...' : 'Pack JSON'}
                </button>
                <button
                  type="button"
                  disabled={packDownloading !== null}
                  onClick={async () => {
                    setPackDownloading('csv');
                    const res = await downloadPromptPack('csv', memberToken);
                    setPackDownloading(null);
                    if (!res.ok || !res.blob || !res.filename) {
                      setFeedback({ type: 'err', text: res.error || (isZh ? '下载失败' : 'Download failed.') });
                      return;
                    }
                    const blobUrl = URL.createObjectURL(res.blob);
                    const anchor = document.createElement('a');
                    anchor.href = blobUrl;
                    anchor.download = res.filename;
                    document.body.appendChild(anchor);
                    anchor.click();
                    anchor.remove();
                    URL.revokeObjectURL(blobUrl);
                  }}
                  className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {packDownloading === 'csv' ? '...' : 'Pack CSV'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onNavigatePricing}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5C400] text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                {isZh ? '前往购买' : 'View pack'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Cloud Bookmarks Panel */}
      <section className="p-6 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-[#EAB308]" aria-hidden="true" />
              <span>
                {isZh
                  ? `云端收藏夹（${savedIds.size} 条）`
                  : `Cloud Bookmarks (${savedIds.size})`}
              </span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {isZh
                ? '点击同步按钮即可将浏览器本地收藏与云端账号合并。'
                : 'Merge local browser bookmarks into your cloud account across devices.'}
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={handleCloudSync}
            data-testid="account-sync-bookmarks"
            className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:border-zinc-950 dark:hover:border-[#F5C400] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{syncing ? (isZh ? '同步中...' : 'Syncing...') : isZh ? '立即同步至云端' : 'Sync to Cloud'}</span>
          </button>
        </div>

        {savedCases.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
            {isZh
              ? '还没有收藏任何提示词。在首页或分类页点击作品右上角书签图标即可添加。'
              : 'No bookmarked prompts yet. Click the bookmark icon on any gallery card to save it here.'}
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {savedCases.slice(0, 30).map((item) => (
              <li key={item.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <a
                    href={`/prompt/${encodeURIComponent(item.id)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectCase(item);
                    }}
                    className="text-sm font-medium text-zinc-950 dark:text-zinc-100 hover:underline truncate block"
                  >
                    {isZh ? item.titleZh : item.titleEn}
                  </a>
                  <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {item.id} · {item.model} · {item.aspectRatio} · {item.resolution}
                  </p>
                </div>
                <a
                  href={`/prompt/${encodeURIComponent(item.id)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectCase(item);
                  }}
                  aria-label={isZh ? '查看详情' : 'Inspect prompt'}
                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
