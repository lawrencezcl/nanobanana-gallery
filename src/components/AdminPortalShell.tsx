import { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Images,
  ShieldCheck,
  RefreshCw,
  FileWarning,
  Globe,
  LogOut,
  Plus,
  Search,
  CheckCircle2,
  Archive,
  Pencil,
  Download,
  ExternalLink,
  AlertTriangle,
  X,
  RotateCcw,
} from 'lucide-react';
import type {
  AspectRatio,
  CaseStatus,
  Category,
  Language,
  NanoModel,
  PromptCase,
  ResolutionTier,
  SyncRun,
  TakedownRequest,
} from '../types/case';
import {
  computeCategoryDistribution,
  computeLibraryMetrics,
} from '../lib/searchAndFilter';
import { evaluateQualityGate } from '../lib/dedup';
import { isSafeHttpsUrl, type AdminSession } from '../lib/adminAuth';
import { CaseArtwork } from './CaseArtwork';

type AdminTab = 'overview' | 'cases' | 'moderation' | 'sync' | 'takedowns' | 'seo';

export interface AdminAuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
}

export interface NewCasePayload {
  titleZh: string;
  titleEn: string;
  imageUrl: string;
  promptText: string;
  categoryId: number;
  model: NanoModel;
  aspectRatio: AspectRatio;
  resolution: ResolutionTier;
  styleTags: string[];
  author: string;
  sourceUrl: string;
  status: CaseStatus;
}

export interface CaseEditPayload {
  titleZh: string;
  titleEn: string;
  promptText: string;
  categoryId: number;
  model: NanoModel;
  styleTags: string[];
  status: CaseStatus;
}

interface AdminPortalShellProps {
  lang: Language;
  session: AdminSession;
  cases: PromptCase[];
  categories: Category[];
  syncRuns: SyncRun[];
  tickets: TakedownRequest[];
  auditLog: AdminAuditEntry[];
  onToggleLang: () => void;
  onBackToSite: () => void;
  onLogout: () => void;
  onRunIncrementalSync: () => {
    added: number;
    variants: number;
    duplicates: number;
    filtered: number;
  };
  onCreateCase: (payload: NewCasePayload) => void;
  onEditCase: (caseId: string, patch: CaseEditPayload) => void;
  onApproveCase: (caseId: string) => void;
  onApproveAllPending: () => number;
  onRejectCase: (caseId: string) => void;
  onUpdateCategory: (caseId: string, categoryId: number) => void;
  onBatchRecategorize: (tag: string, targetCategoryId: number) => number;
  onUpdateTicketStatus: (ticketId: string, status: TakedownRequest['status']) => void;
}

const CASES_PER_PAGE = 15;

export function AdminPortalShell({
  lang,
  session,
  cases,
  categories,
  syncRuns,
  tickets,
  auditLog,
  onToggleLang,
  onBackToSite,
  onLogout,
  onRunIncrementalSync,
  onCreateCase,
  onEditCase,
  onApproveCase,
  onApproveAllPending,
  onRejectCase,
  onUpdateCategory,
  onBatchRecategorize,
  onUpdateTicketStatus,
}: AdminPortalShellProps) {
  const isZh = lang === 'zh';
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Catalog Manager filters & pagination
  const [caseQuery, setCaseQuery] = useState('');
  const [caseStatusFilter, setCaseStatusFilter] = useState<'all' | CaseStatus>('all');
  const [caseCatFilter, setCaseCatFilter] = useState<number>(0);
  const [casePage, setCasePage] = useState(1);

  // Batch re-categorize state
  const [batchTag, setBatchTag] = useState('');
  const [batchTargetCat, setBatchTargetCat] = useState<number>(categories[0]?.id ?? 1);

  // Create Case Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newCase, setNewCase] = useState<NewCasePayload>({
    titleZh: '',
    titleEn: '',
    imageUrl: '',
    promptText: '',
    categoryId: 1,
    model: 'nano-banana-3',
    aspectRatio: '3:4',
    resolution: '2K',
    styleTags: ['editorial'],
    author: session.username,
    sourceUrl: 'https://bananagallery.art',
    status: 'published',
  });
  const [newTagsInput, setNewTagsInput] = useState('editorial, nano-banana');

  // Edit Case Modal state
  const [editingCase, setEditingCase] = useState<PromptCase | null>(null);
  const [editDraft, setEditDraft] = useState<CaseEditPayload | null>(null);
  const [editTagsInput, setEditTagsInput] = useState('');

  // Managed open-source sync sources toggle state
  const [enabledSources, setEnabledSources] = useState<Record<string, boolean>>({
    youmind: true,
    jau123: true,
    glidea: true,
  });

  const metrics = useMemo(() => computeLibraryMetrics(cases, syncRuns), [cases, syncRuns]);
  const distribution = useMemo(
    () => computeCategoryDistribution(cases, categories),
    [cases, categories],
  );
  const pendingCases = useMemo(() => cases.filter((c) => c.status === 'pending'), [cases]);
  const openTicketsCount = useMemo(
    () => tickets.filter((tk) => tk.status === 'received').length,
    [tickets],
  );
  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  // Filtered cases for Catalog Manager
  const filteredCatalog = useMemo(() => {
    const q = caseQuery.trim().toLowerCase();
    return cases.filter((item) => {
      if (caseStatusFilter !== 'all' && item.status !== caseStatusFilter) return false;
      if (caseCatFilter !== 0 && item.categoryId !== caseCatFilter) return false;
      if (q) {
        const hay = `${item.id} ${item.titleZh} ${item.titleEn} ${item.promptText} ${item.styleTags.join(' ')} ${item.source.author}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, caseQuery, caseStatusFilter, caseCatFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCatalog.length / CASES_PER_PAGE));
  const safePage = Math.min(casePage, totalPages);
  const pagedCatalog = useMemo(
    () => filteredCatalog.slice((safePage - 1) * CASES_PER_PAGE, safePage * CASES_PER_PAGE),
    [filteredCatalog, safePage],
  );

  const handleRunSync = () => {
    const res = onRunIncrementalSync();
    setBannerNotice(
      isZh
        ? `增量采集完成：新增 ${res.added} 条、变体 ${res.variants} 条进入待审队列；双层去重拦截 ${res.duplicates} 条、质量闸门过滤 ${res.filtered} 条。`
        : `Sync completed: ${res.added} new + ${res.variants} variant queued for moderation; ${res.duplicates} duplicates skipped, ${res.filtered} filtered.`,
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (!newCase.titleZh.trim() || !newCase.promptText.trim()) {
      setCreateError(isZh ? '请填写案例标题与完整提示词。' : 'Title and prompt text are required.');
      return;
    }
    if (newCase.imageUrl.trim() && !isSafeHttpsUrl(newCase.imageUrl)) {
      setCreateError(
        isZh ? '图片链接必须为合法的 https:// 地址。' : 'Image URL must be a valid https:// URL.',
      );
      return;
    }
    if (newCase.sourceUrl.trim() && !isSafeHttpsUrl(newCase.sourceUrl)) {
      setCreateError(
        isZh ? '来源链接必须为合法的 https:// 地址。' : 'Source URL must be a valid https:// URL.',
      );
      return;
    }

    const gate = evaluateQualityGate({
      promptText: newCase.promptText,
      width: 1024,
      height: 1024,
      phash: '0000000000000000',
    });
    if (!gate.passed) {
      setCreateError(gate.reasons[0]);
      return;
    }

    const parsedTags = newTagsInput
      .split(/[,，\s]+/)
      .map((s) => s.trim().replace(/^#/, ''))
      .filter(Boolean);

    onCreateCase({
      ...newCase,
      titleZh: newCase.titleZh.trim(),
      titleEn: newCase.titleEn.trim() || newCase.titleZh.trim(),
      imageUrl: newCase.imageUrl.trim(),
      promptText: newCase.promptText.trim(),
      sourceUrl: newCase.sourceUrl.trim() || 'https://bananagallery.art',
      author: newCase.author.trim() || session.username,
      styleTags: parsedTags.length > 0 ? parsedTags.slice(0, 6) : ['nano-banana'],
    });

    setShowCreateModal(false);
    setNewCase((prev) => ({ ...prev, titleZh: '', titleEn: '', imageUrl: '', promptText: '' }));
    setBannerNotice(isZh ? '已成功创建新案例并同步至图库。' : 'New case created and synced.');
  };

  const openEditModal = (item: PromptCase) => {
    setEditingCase(item);
    setEditDraft({
      titleZh: item.titleZh,
      titleEn: item.titleEn,
      promptText: item.promptText,
      categoryId: item.categoryId,
      model: item.model,
      styleTags: item.styleTags,
      status: item.status,
    });
    setEditTagsInput(item.styleTags.join(', '));
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCase || !editDraft) return;
    const tags = editTagsInput
      .split(/[,，\s]+/)
      .map((s) => s.trim().replace(/^#/, ''))
      .filter(Boolean);
    onEditCase(editingCase.id, {
      ...editDraft,
      titleZh: editDraft.titleZh.trim() || editingCase.titleZh,
      titleEn: editDraft.titleEn.trim() || editingCase.titleEn,
      promptText: editDraft.promptText.trim() || editingCase.promptText,
      styleTags: tags.length > 0 ? tags.slice(0, 6) : editingCase.styleTags,
    });
    setBannerNotice(
      isZh ? `已更新案例 ${editingCase.id}。` : `Updated case ${editingCase.id}.`,
    );
    setEditingCase(null);
    setEditDraft(null);
  };

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = batchTag.trim().replace(/^#/, '');
    if (!cleaned) return;
    const count = onBatchRecategorize(cleaned, batchTargetCat);
    setBannerNotice(
      isZh
        ? `批量分类迁移完成：共更新 ${count.toLocaleString()} 条包含 #${cleaned} 的案例。`
        : `Batch move complete: updated ${count.toLocaleString()} cases tagged #${cleaned}.`,
    );
    setBatchTag('');
  };

  const handleExportFilteredJson = () => {
    const sample = filteredCatalog.slice(0, 500);
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bananagallery-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBannerNotice(
      isZh
        ? `已导出前 ${sample.length} 条筛选结果 JSON。`
        : `Exported ${sample.length} filtered cases as JSON.`,
    );
  };

  const navItems: {
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { id: 'overview', label: isZh ? '数据概览' : 'Overview', icon: LayoutDashboard },
    {
      id: 'cases',
      label: isZh ? '案例内容管理' : 'Case Catalog',
      icon: Images,
    },
    {
      id: 'moderation',
      label: isZh ? '待审核队列' : 'Moderation',
      icon: ShieldCheck,
      badge: pendingCases.length,
    },
    { id: 'sync', label: isZh ? '采集与信源' : 'Sync & Sources', icon: RefreshCw },
    {
      id: 'takedowns',
      label: isZh ? '版权下架工单' : 'Takedowns',
      icon: FileWarning,
      badge: openTicketsCount,
    },
    { id: 'seo', label: isZh ? 'SEO 与站点配置' : 'SEO & Site', icon: Globe },
  ];

  return (
    <div className="min-h-screen bg-[#F4F4F5] text-zinc-950 flex flex-col lg:flex-row">
      {/* Dedicated Isolated Admin Sidebar */}
      <aside className="lg:w-64 shrink-0 bg-zinc-950 text-zinc-200 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-zinc-800">
        <div className="p-4 sm:p-5 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-display text-base font-bold text-white tracking-tight">
                BananaGallery<span className="text-[#F5C400]">.art</span>
              </p>
              <p className="text-[11px] font-mono text-zinc-500">ADMIN CONSOLE</p>
            </div>
            <button
              type="button"
              onClick={onToggleLang}
              className="px-2.5 py-1 text-[11px] font-medium text-zinc-300 border border-zinc-800 hover:border-zinc-600 rounded-md cursor-pointer"
            >
              {isZh ? 'EN' : '中文'}
            </button>
          </div>

          <nav aria-label="Admin Navigation" className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#F5C400] text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                        active ? 'bg-zinc-950 text-[#F5C400]' : 'bg-zinc-800 text-zinc-200'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Admin Session Footer */}
        <div className="p-4 sm:p-5 border-t border-zinc-800/80 space-y-3">
          <div className="text-xs space-y-0.5">
            <p className="text-white font-medium truncate">{session.username}</p>
            <p className="text-[11px] font-mono text-zinc-500">
              {session.mode === 'env' ? 'Cloudflare Env Auth' : 'Initialized Admin'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToSite}
              className="flex-1 h-8 px-2.5 text-xs text-zinc-300 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '查看前台' : 'Public Site'}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="h-8 px-2.5 text-xs text-red-300 bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              title={isZh ? '退出登录' : 'Sign Out'}
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '退出' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Operations Workspace */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto space-y-6">
        {/* Global Feedback Banner */}
        {bannerNotice && (
          <div
            role="status"
            className="p-3.5 bg-white border border-zinc-300 rounded-xl text-xs sm:text-sm text-zinc-900 flex items-center justify-between gap-4 shadow-xs"
          >
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-xs text-zinc-500 hover:text-zinc-950 underline cursor-pointer shrink-0"
            >
              {isZh ? '关闭' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW DASHBOARD */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950">
                  {isZh ? '运营数据总览' : 'Operations Overview'}
                </h1>
                <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                  {isZh
                    ? '实时掌握 BananaGallery.art 万级图库健康度、审核待办与 12 大类平衡指标。'
                    : 'Real-time catalog health, moderation backlog, and 12-category balance for BananaGallery.art.'}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="h-10 px-4 text-xs font-semibold text-white bg-zinc-950 hover:bg-zinc-800 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#F5C400]" aria-hidden="true" />
                  <span>{isZh ? '新增案例' : 'New Case'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunSync}
                  className="h-10 px-4 text-xs font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>{isZh ? '执行增量采集' : 'Run Sync'}</span>
                </button>
              </div>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 bg-white border border-zinc-200 rounded-xl space-y-1">
                <p className="text-xs text-zinc-500">{isZh ? '线上已发布案例' : 'Published Cases'}</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-zinc-950">
                  {metrics.publishedCount.toLocaleString()}
                </p>
                <p className="text-xs font-mono tabular-nums text-zinc-500">
                  {isZh ? `已归档: ${metrics.archivedCount}` : `Archived: ${metrics.archivedCount}`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('moderation')}
                className="p-5 bg-white border border-zinc-200 hover:border-zinc-400 rounded-xl space-y-1 text-left transition-colors cursor-pointer"
              >
                <p className="text-xs text-zinc-500">{isZh ? '待审核队列' : 'Pending Review'}</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-amber-600">
                  {metrics.pendingCount.toLocaleString()}
                </p>
                <p className="text-xs text-zinc-500">
                  {isZh ? '点击进入审核工作台 →' : 'Open moderation queue →'}
                </p>
              </button>

              <div className="p-5 bg-white border border-zinc-200 rounded-xl space-y-1">
                <p className="text-xs text-zinc-500">{isZh ? '提示词覆盖 / 采集成功率' : 'Coverage / Sync Rate'}</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700">
                  {metrics.promptCoveragePct}% · {metrics.avgSyncSuccessPct}%
                </p>
                <p className="text-xs font-mono tabular-nums text-zinc-500">
                  {isZh ? `双层去重拦截 ${metrics.duplicateRatePct}%` : `Dedup catch ${metrics.duplicateRatePct}%`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('takedowns')}
                className="p-5 bg-white border border-zinc-200 hover:border-zinc-400 rounded-xl space-y-1 text-left transition-colors cursor-pointer"
              >
                <p className="text-xs text-zinc-500">{isZh ? '待处理版权工单' : 'Open Takedowns'}</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-zinc-950">
                  {openTicketsCount}
                </p>
                <p className="text-xs text-zinc-500">
                  {isZh ? `总计 ${tickets.length} 条工单 · 24h SLA` : `${tickets.length} total · 24h SLA`}
                </p>
              </button>
            </div>

            {/* Category Balance + Recent Audit Log */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-7 p-5 bg-white border border-zinc-200 rounded-xl space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-zinc-950">
                    {isZh ? '12 大类库容分布监控' : '12-Category Balance Monitor'}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {isZh
                      ? '单类占比超过 40% 自动触发降权告警，保持图库视觉多样性。'
                      : 'Categories exceeding 40% share trigger automatic throttling alerts.'}
                  </p>
                </div>

                <div className="space-y-2.5">
                  {distribution.map((row) => (
                    <div key={row.category.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-zinc-900">
                            {isZh ? row.category.nameZh : row.category.nameEn}
                          </span>
                          {row.overweight && (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              {isZh ? '超 40% 告警' : '> 40% Alert'}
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
                <div>
                  <h2 className="font-display text-lg font-semibold text-zinc-950">
                    {isZh ? '管理员操作审计日志' : 'Admin Session Audit Log'}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {isZh ? '记录当前会话中的关键增删改审与采集动作。' : 'Tracks key moderation, edits, and sync actions.'}
                  </p>
                </div>

                {auditLog.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-6 text-center">
                    {isZh ? '暂无操作记录' : 'No actions logged yet.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-100 max-h-80 overflow-y-auto">
                    {auditLog.slice(0, 12).map((entry) => (
                      <li key={entry.id} className="py-2.5 text-xs space-y-0.5">
                        <p className="text-zinc-900">{entry.action}</p>
                        <p className="font-mono text-[11px] text-zinc-400">
                          {entry.actor} · {entry.at.replace('T', ' ').slice(11, 19)} UTC
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: CASE CATALOG CRUD MANAGER */}
        {activeTab === 'cases' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-zinc-950">
                  {isZh ? '案例内容管理' : 'Case Catalog Manager'}
                </h1>
                <p className="text-xs text-zinc-600 mt-1">
                  {isZh
                    ? `检索、新增、编辑、上下架管理全库 ${cases.length.toLocaleString()} 条 Nano Banana 图文案例。`
                    : `Search, create, edit, publish, and archive across all ${cases.length.toLocaleString()} catalog entries.`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportFilteredJson}
                  className="h-9 px-3.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isZh ? '导出 JSON' : 'Export JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="h-9 px-4 text-xs font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>{isZh ? '新增案例' : 'Create Case'}</span>
                </button>
              </div>
            </div>

            {/* Filters Bar */}
            <div className="p-4 bg-white border border-zinc-200 rounded-xl grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search
                  className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={caseQuery}
                  onChange={(e) => {
                    setCaseQuery(e.target.value);
                    setCasePage(1);
                  }}
                  placeholder={isZh ? '搜索 ID、标题、提示词、标签或作者...' : 'Search ID, title, prompt, tag...'}
                  className="w-full h-9 pl-9 pr-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                />
              </div>

              <select
                value={caseCatFilter}
                onChange={(e) => {
                  setCaseCatFilter(Number(e.target.value));
                  setCasePage(1);
                }}
                aria-label={isZh ? '按分类筛选' : 'Filter by category'}
                className="md:col-span-4 h-9 px-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
              >
                <option value={0}>{isZh ? '全部 12 大类' : 'All 12 Categories'}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {isZh ? cat.nameZh : cat.nameEn}
                  </option>
                ))}
              </select>

              <select
                value={caseStatusFilter}
                onChange={(e) => {
                  setCaseStatusFilter(e.target.value as 'all' | CaseStatus);
                  setCasePage(1);
                }}
                aria-label={isZh ? '按状态筛选' : 'Filter by status'}
                className="md:col-span-3 h-9 px-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
              >
                <option value="all">{isZh ? '全部状态' : 'All Statuses'}</option>
                <option value="published">{isZh ? '已发布 (published)' : 'Published'}</option>
                <option value="pending">{isZh ? '待审核 (pending)' : 'Pending'}</option>
                <option value="archived">{isZh ? '已下架 (archived)' : 'Archived'}</option>
              </select>
            </div>

            {/* Catalog Table */}
            <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <th className="py-3 px-4 font-medium">{isZh ? '预览 / 案例' : 'Case'}</th>
                    <th className="py-3 px-3 font-medium">{isZh ? '分类' : 'Category'}</th>
                    <th className="py-3 px-3 font-medium">{isZh ? '模型 / 规格' : 'Model'}</th>
                    <th className="py-3 px-3 font-medium">{isZh ? '状态' : 'Status'}</th>
                    <th className="py-3 px-4 font-medium text-right">{isZh ? '管理操作' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {pagedCatalog.map((item) => {
                    const cat = categoryById.get(item.categoryId);
                    const title = isZh ? item.titleZh : item.titleEn;
                    return (
                      <tr key={item.id} className="hover:bg-zinc-50/70">
                        <td className="py-3 px-4 max-w-md">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-lg overflow-hidden border border-zinc-200 shrink-0 bg-zinc-100">
                              <CaseArtwork item={item} alt={title} className="w-full h-full aspect-square" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-zinc-950 truncate">{title}</p>
                              <p className="text-[11px] font-mono text-zinc-400 truncate">
                                {item.id} · {item.source.siteName}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-zinc-700">
                          {cat ? (isZh ? cat.nameZh : cat.nameEn) : item.categoryId}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono text-zinc-600">
                          {item.model} · {item.resolution}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md font-mono text-[11px] ${
                              item.status === 'published'
                                ? 'bg-emerald-50 text-emerald-700'
                                : item.status === 'pending'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-zinc-100 text-zinc-500'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="h-7 px-2.5 text-[11px] font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              <span>{isZh ? '编辑' : 'Edit'}</span>
                            </button>
                            {item.status === 'published' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onRejectCase(item.id);
                                  setBannerNotice(isZh ? `已下架归档 ${item.id}` : `Archived ${item.id}`);
                                }}
                                className="h-7 px-2.5 text-[11px] font-medium text-zinc-600 bg-zinc-100 hover:bg-zinc-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Archive className="w-3 h-3" aria-hidden="true" />
                                <span>{isZh ? '下架' : 'Archive'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onApproveCase(item.id);
                                  setBannerNotice(isZh ? `已重新上架 ${item.id}` : `Published ${item.id}`);
                                }}
                                className="h-7 px-2.5 text-[11px] font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3 text-[#F5C400]" aria-hidden="true" />
                                <span>{isZh ? '上架' : 'Publish'}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Pagination Footer */}
              <div className="px-4 py-3 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
                <span className="font-mono tabular-nums">
                  {isZh
                    ? `共 ${filteredCatalog.length.toLocaleString()} 条 · 第 ${safePage} / ${totalPages} 页`
                    : `${filteredCatalog.length.toLocaleString()} items · Page ${safePage} of ${totalPages}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCasePage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 border border-zinc-200 rounded-lg disabled:opacity-40 hover:border-zinc-400 cursor-pointer"
                  >
                    {isZh ? '上一页' : 'Prev'}
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCasePage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1 border border-zinc-200 rounded-lg disabled:opacity-40 hover:border-zinc-400 cursor-pointer"
                  >
                    {isZh ? '下一页' : 'Next'}
                  </button>
                </div>
              </div>
            </div>

            {/* Batch Tag Re-Categorize Tool */}
            <section className="p-5 bg-white border border-zinc-200 rounded-xl space-y-3">
              <h2 className="font-display text-base font-semibold text-zinc-950">
                {isZh ? '按标签批量迁移分类' : 'Batch Re-Categorize by Style Tag'}
              </h2>
              <form onSubmit={handleBatchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="text"
                  value={batchTag}
                  onChange={(e) => setBatchTag(e.target.value)}
                  placeholder={isZh ? '输入风格标签，如 isometric / poster' : 'Style tag, e.g. isometric'}
                  className="sm:col-span-5 h-9 px-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                />
                <select
                  value={batchTargetCat}
                  onChange={(e) => setBatchTargetCat(Number(e.target.value))}
                  className="sm:col-span-4 h-9 px-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isZh ? cat.nameZh : cat.nameEn}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="sm:col-span-3 h-9 px-4 text-xs font-semibold text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg cursor-pointer"
                >
                  {isZh ? '执行批量迁移' : 'Apply Batch Move'}
                </button>
              </form>
            </section>
          </div>
        )}

        {/* TAB 3: MODERATION QUEUE */}
        {activeTab === 'moderation' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-zinc-950">
                  {isZh ? `待审核案例队列 (${pendingCases.length})` : `Moderation Queue (${pendingCases.length})`}
                </h1>
                <p className="text-xs text-zinc-600 mt-1">
                  {isZh
                    ? '所有新采集案例经 NSFW 筛查与双层去重后进入待审队列，确认分类无误后即可一键发布。'
                    : 'Newly ingested items pass NSFW & dedup gates before entering this moderation queue.'}
                </p>
              </div>
              {pendingCases.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const count = onApproveAllPending();
                    setBannerNotice(
                      isZh ? `已一键审核通过并上架 ${count} 条案例。` : `Approved and published ${count} cases.`,
                    );
                  }}
                  className="h-9 px-4 text-xs font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{isZh ? '一键全部通过' : 'Approve All Pending'}</span>
                </button>
              )}
            </div>

            {pendingCases.length === 0 ? (
              <div className="p-10 bg-white border border-zinc-200 rounded-xl text-center text-sm text-zinc-500">
                {isZh ? '当前审核队列已清空，所有合规案例均已上架。' : 'Moderation queue is clear.'}
              </div>
            ) : (
              <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200">
                {pendingCases.map((item) => {
                  const title = isZh ? item.titleZh : item.titleEn;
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
                          <span className="font-mono text-zinc-800">{item.id}</span>
                          <span>·</span>
                          <span>{item.model}</span>
                          <span>·</span>
                          <span>{item.source.siteName}</span>
                        </div>
                        <h3 className="font-medium text-sm text-zinc-950">{title}</h3>
                        <p className="text-xs text-zinc-600 line-clamp-2">{item.promptText}</p>
                      </div>
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto shrink-0">
                        <select
                          value={item.categoryId}
                          onChange={(e) => onUpdateCategory(item.id, Number(e.target.value))}
                          className="h-9 px-2.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                        >
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {isZh ? cat.nameZh : cat.nameEn}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => onApproveCase(item.id)}
                          className="h-9 px-3.5 text-xs font-semibold text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#F5C400]" aria-hidden="true" />
                          <span>{isZh ? '通过上架' : 'Approve'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectCase(item.id)}
                          className="h-9 px-3 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isZh ? '驳回' : 'Archive'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SYNC PIPELINES & SOURCES */}
        {activeTab === 'sync' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-zinc-950">
                  {isZh ? '采集调度与开源信源管理' : 'Sync Pipelines & Data Sources'}
                </h1>
                <p className="text-xs text-zinc-600 mt-1">
                  {isZh
                    ? '管理 GitHub Actions 每 4 小时自动同步流水线与上游开源提示词仓库。'
                    : 'Manage the 4-hour GitHub Actions ingestion cadence and upstream open-source prompt repos.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunSync}
                className="h-10 px-4 text-xs font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>{isZh ? '立即运行增量采集' : 'Trigger Incremental Sync'}</span>
              </button>
            </div>

            {/* Active Sources */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  key: 'youmind',
                  name: 'YouMind-OpenLab/nano-banana-pro-prompts',
                  type: 'GitHub Structured Dataset',
                  yields: '21,311 raw -> 8,500+ selected',
                },
                {
                  key: 'jau123',
                  name: 'jau123/nanobanana-trending-prompts',
                  type: 'Trending X / Social Feed',
                  yields: '1,417 verified trending prompts',
                },
                {
                  key: 'glidea',
                  name: 'glidea/banana-prompt-quicker',
                  type: 'Chinese Curated Prompts',
                  yields: '223 curated Chinese prompts',
                },
              ].map((src) => {
                const on = enabledSources[src.key];
                return (
                  <div
                    key={src.key}
                    className="p-4 bg-white border border-zinc-200 rounded-xl flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-mono text-zinc-500">{src.type}</p>
                      <p className="text-sm font-semibold text-zinc-950 break-all">{src.name}</p>
                      <p className="text-xs text-zinc-600">{src.yields}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                      <span
                        className={`text-[11px] font-mono ${on ? 'text-emerald-700' : 'text-zinc-400'}`}
                      >
                        {on ? (isZh ? '已启用' : 'ACTIVE') : isZh ? '已暂停' : 'PAUSED'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEnabledSources((prev) => ({ ...prev, [src.key]: !prev[src.key] }))
                        }
                        className="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline cursor-pointer"
                      >
                        {on ? (isZh ? '暂停采集' : 'Pause') : isZh ? '恢复启用' : 'Enable'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sync Runs Table */}
            <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500 bg-zinc-50">
                    <th className="py-3 px-4 font-medium">{isZh ? '任务批次' : 'Run ID'}</th>
                    <th className="py-3 px-4 font-medium">{isZh ? '触发方式' : 'Trigger'}</th>
                    <th className="py-3 px-4 font-medium">{isZh ? '信源明细' : 'Sources'}</th>
                    <th className="py-3 px-4 font-medium text-right">{isZh ? '新增 / 变体' : 'New / Var'}</th>
                    <th className="py-3 px-4 font-medium text-right">{isZh ? '去重 / 过滤' : 'Dup / Filt'}</th>
                    <th className="py-3 px-4 font-medium text-right">{isZh ? '成功率' : 'Rate'}</th>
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
                        {run.sourceStats.map((s) => (
                          <div key={s.source} className="truncate max-w-xs">
                            <span className="text-zinc-900">{s.source}</span>{' '}
                            <span className="font-mono text-zinc-400">
                              (+{s.accepted.toLocaleString()})
                            </span>
                          </div>
                        ))}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-950 whitespace-nowrap">
                        +{run.casesNew.toLocaleString()} / {run.casesVariant}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-600 whitespace-nowrap">
                        {run.casesDup.toLocaleString()} / {run.casesFiltered.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                        {run.successRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: TAKEDOWN & COMPLIANCE TICKETS */}
        {activeTab === 'takedowns' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-zinc-950">
                {isZh ? '版权与下架合规工单' : 'Copyright & Takedown Tickets'}
              </h1>
              <p className="text-xs text-zinc-600 mt-1">
                {isZh
                  ? '处理原作者通过前台合规通道提交的下架或署名修正请求（24 小时响应 SLA）。'
                  : 'Resolve creator removal or attribution update requests submitted from the public compliance page.'}
              </p>
            </div>

            {tickets.length === 0 ? (
              <div className="p-10 bg-white border border-zinc-200 rounded-xl text-center text-sm text-zinc-500">
                {isZh ? '暂无版权下架工单。' : 'No takedown tickets submitted yet.'}
              </div>
            ) : (
              <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200">
                {tickets.map((tk) => (
                  <div
                    key={tk.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-zinc-950">{tk.id}</span>
                        {tk.caseId && (
                          <span className="font-mono text-zinc-600">Case: {tk.caseId}</span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                            tk.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {tk.status}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-800">{tk.reason}</p>
                      <p className="text-[11px] text-zinc-500 font-mono truncate">
                        {tk.requesterName} ({tk.contactEmail}) · {tk.originalUrl}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {tk.caseId && (
                        <button
                          type="button"
                          onClick={() => {
                            onRejectCase(tk.caseId!);
                            onUpdateTicketStatus(tk.id, 'resolved');
                            setBannerNotice(
                              isZh
                                ? `已下架关联案例 ${tk.caseId} 并将工单 ${tk.id} 标记为已完成。`
                                : `Archived linked case ${tk.caseId} and resolved ticket ${tk.id}.`,
                            );
                          }}
                          className="h-8 px-3 text-xs font-semibold text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg cursor-pointer"
                        >
                          {isZh ? '下架关联案例并结单' : 'Archive Case & Resolve'}
                        </button>
                      )}
                      {tk.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => onUpdateTicketStatus(tk.id, 'resolved')}
                          className="h-8 px-3 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 rounded-lg cursor-pointer"
                        >
                          {isZh ? '标记已处理' : 'Mark Resolved'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: SEO & SITE OPERATIONS */}
        {activeTab === 'seo' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-zinc-950">
                {isZh ? 'SEO 与域名上线配置 (bananagallery.art)' : 'SEO & Domain Operations (bananagallery.art)'}
              </h1>
              <p className="text-xs text-zinc-600 mt-1">
                {isZh
                  ? '全站 Canonical、XML Sitemap、Schema.org 结构化数据与爬虫安全策略总览。'
                  : 'Canonical domain, XML Sitemap, Schema.org structured data, and crawler access status.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: isZh ? '主域名 Canonical 与 Hreflang' : 'Primary Canonical & Hreflang',
                  detail: 'https://bananagallery.art/ (zh-CN · en · x-default)',
                  status: 'READY',
                },
                {
                  title: isZh ? 'XML Sitemap 站点地图' : 'XML Sitemap Coverage',
                  detail: '15 URLs (首页 + 分类目录 + 12 个独立分类落地页 + 合规页)',
                  status: 'LIVE',
                  href: '/sitemap.xml',
                },
                {
                  title: isZh ? '后台隔离与爬虫屏蔽' : 'Admin Crawler Isolation',
                  detail: 'robots.txt Disallow /admin + X-Robots-Tag: noindex + 隐藏前台入口',
                  status: 'ENFORCED',
                  href: '/robots.txt',
                },
                {
                  title: isZh ? 'Schema.org JSON-LD 富摘要' : 'Schema.org JSON-LD Graph',
                  detail: 'Organization · WebSite (SearchAction) · WebApplication · FAQPage · ItemList · BreadcrumbList',
                  status: 'ACTIVE',
                },
                {
                  title: isZh ? 'AI 搜索引擎索引 (llms.txt)' : 'AI Search Discovery (llms.txt)',
                  detail: '面向 ChatGPT Search / Perplexity / Gemini 的结构化站点说明书',
                  status: 'LIVE',
                  href: '/llms.txt',
                },
                {
                  title: isZh ? '社交分享卡片 (OpenGraph & X)' : 'OpenGraph & X Cards',
                  detail: '1280×720 /og-cover.jpg + 动态路由标题/摘要 + SVG Favicon',
                  status: 'ACTIVE',
                  href: '/og-cover.jpg',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-4 bg-white border border-zinc-200 rounded-xl flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-zinc-950">{item.title}</p>
                    <p className="text-xs text-zinc-600">{item.detail}</p>
                    {item.href && (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono text-zinc-900 underline underline-offset-4 pt-1"
                      >
                        <span>{item.href}</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-700 bg-emerald-50 rounded-md shrink-0">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CREATE CASE MODAL */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                {isZh ? '新增 Nano Banana 图文案例' : 'Create New Prompt Case'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    {isZh ? '中文标题 *' : 'Chinese Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newCase.titleZh}
                    onChange={(e) => setNewCase({ ...newCase, titleZh: e.target.value })}
                    className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    {isZh ? '英文标题' : 'English Title'}
                  </label>
                  <input
                    type="text"
                    value={newCase.titleEn}
                    onChange={(e) => setNewCase({ ...newCase, titleEn: e.target.value })}
                    className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  {isZh ? '示例图 URL (https://)' : 'Image URL (https://)'}
                </label>
                <input
                  type="url"
                  value={newCase.imageUrl}
                  onChange={(e) => setNewCase({ ...newCase, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  {isZh ? '完整提示词 Prompt *' : 'Full Prompt Text *'}
                </label>
                <textarea
                  rows={4}
                  required
                  value={newCase.promptText}
                  onChange={(e) => setNewCase({ ...newCase, promptText: e.target.value })}
                  className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <select
                  value={newCase.categoryId}
                  onChange={(e) => setNewCase({ ...newCase, categoryId: Number(e.target.value) })}
                  className="h-9 px-2 bg-zinc-50 border border-zinc-200 rounded-lg"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isZh ? cat.nameZh : cat.nameEn}
                    </option>
                  ))}
                </select>
                <select
                  value={newCase.model}
                  onChange={(e) => setNewCase({ ...newCase, model: e.target.value as NanoModel })}
                  className="h-9 px-2 bg-zinc-50 border border-zinc-200 rounded-lg"
                >
                  <option value="nano-banana-3">Nano Banana 3</option>
                  <option value="nano-banana-pro">Nano Banana Pro</option>
                  <option value="nano-banana-2.1">Nano Banana 2.1</option>
                </select>
                <select
                  value={newCase.aspectRatio}
                  onChange={(e) =>
                    setNewCase({ ...newCase, aspectRatio: e.target.value as AspectRatio })
                  }
                  className="h-9 px-2 bg-zinc-50 border border-zinc-200 rounded-lg"
                >
                  {(['3:4', '4:3', '1:1', '16:9', '9:16'] as AspectRatio[]).map((ar) => (
                    <option key={ar} value={ar}>
                      {ar}
                    </option>
                  ))}
                </select>
                <select
                  value={newCase.resolution}
                  onChange={(e) =>
                    setNewCase({ ...newCase, resolution: e.target.value as ResolutionTier })
                  }
                  className="h-9 px-2 bg-zinc-50 border border-zinc-200 rounded-lg"
                >
                  {(['1K', '2K', '4K', '8K'] as ResolutionTier[]).map((res) => (
                    <option key={res} value={res}>
                      {res}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    {isZh ? '风格标签（逗号分隔）' : 'Style Tags (comma-separated)'}
                  </label>
                  <input
                    type="text"
                    value={newTagsInput}
                    onChange={(e) => setNewTagsInput(e.target.value)}
                    className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    {isZh ? '发布状态' : 'Initial Status'}
                  </label>
                  <select
                    value={newCase.status}
                    onChange={(e) =>
                      setNewCase({ ...newCase, status: e.target.value as CaseStatus })
                    }
                    className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                  >
                    <option value="published">{isZh ? '直接发布 (published)' : 'Published'}</option>
                    <option value="pending">{isZh ? '进入待审 (pending)' : 'Pending'}</option>
                  </select>
                </div>
              </div>

              {createError && (
                <p role="alert" className="text-red-600 font-medium">
                  {createError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 px-4 text-zinc-700 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  {isZh ? '取消' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-lg cursor-pointer"
                >
                  {isZh ? '保存案例' : 'Save Case'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT CASE MODAL */}
      {editingCase && editDraft && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                {isZh ? `编辑案例 · ${editingCase.id}` : `Edit Case · ${editingCase.id}`}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingCase(null);
                  setEditDraft(null);
                }}
                className="p-1 text-zinc-400 hover:text-zinc-950 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    {isZh ? '中文标题' : 'Chinese Title'}
                  </label>
                  <input
                    type="text"
                    value={editDraft.titleZh}
                    onChange={(e) => setEditDraft({ ...editDraft, titleZh: e.target.value })}
                    className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    {isZh ? '英文标题' : 'English Title'}
                  </label>
                  <input
                    type="text"
                    value={editDraft.titleEn}
                    onChange={(e) => setEditDraft({ ...editDraft, titleEn: e.target.value })}
                    className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  {isZh ? '提示词 Prompt' : 'Prompt Text'}
                </label>
                <textarea
                  rows={5}
                  value={editDraft.promptText}
                  onChange={(e) => setEditDraft({ ...editDraft, promptText: e.target.value })}
                  className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={editDraft.categoryId}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, categoryId: Number(e.target.value) })
                  }
                  className="h-9 px-2 bg-zinc-50 border border-zinc-200 rounded-lg"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {isZh ? cat.nameZh : cat.nameEn}
                    </option>
                  ))}
                </select>
                <select
                  value={editDraft.model}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, model: e.target.value as NanoModel })
                  }
                  className="h-9 px-2 bg-zinc-50 border border-zinc-200 rounded-lg"
                >
                  <option value="nano-banana-3">Nano Banana 3</option>
                  <option value="nano-banana-pro">Nano Banana Pro</option>
                  <option value="nano-banana-2.1">Nano Banana 2.1</option>
                </select>
                <select
                  value={editDraft.status}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, status: e.target.value as CaseStatus })
                  }
                  className="h-9 px-2 bg-zinc-50 border border-zinc-200 rounded-lg"
                >
                  <option value="published">published</option>
                  <option value="pending">pending</option>
                  <option value="archived">archived</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  {isZh ? '风格标签' : 'Style Tags'}
                </label>
                <input
                  type="text"
                  value={editTagsInput}
                  onChange={(e) => setEditTagsInput(e.target.value)}
                  className="w-full h-9 px-3 bg-zinc-50 border border-zinc-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCase(null);
                    setEditDraft(null);
                  }}
                  className="h-9 px-4 text-zinc-700 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  {isZh ? '取消' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 font-semibold text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg cursor-pointer"
                >
                  {isZh ? '保存修改' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
