import { useEffect, useMemo, useState } from 'react';
import type {
  CaseStatus,
  FilterState,
  Language,
  PromptCase,
  SyncRun,
  TakedownRequest,
} from './types/case';
import { CATEGORIES } from './data/categories';
import { INCREMENTAL_SYNC_CANDIDATES, SEED_CASES } from './data/seedCases';
import { INITIAL_SYNC_RUNS } from './data/seedSyncRuns';
import { TRANSLATIONS } from './i18n/translations';
import { filterAndSortCases } from './lib/searchAndFilter';
import { checkDuplicate, computeSimHash64, evaluateQualityGate } from './lib/dedup';
import {
  fetchCatalogManifest,
  fetchCatalogShard,
  type CatalogManifest,
} from './lib/catalogLoader';
import { applySeoToDocument, buildRoutePath } from './lib/seo';
import { logoutAdmin, type AdminSession } from './lib/adminAuth';
import { Header, type AppRoute } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { MasonryGallery } from './components/MasonryGallery';
import { CaseDetailModal } from './components/CaseDetailModal';
import { CategoryDirectoryView } from './components/CategoryDirectoryView';
import { AboutComplianceView } from './components/AboutComplianceView';
import { AdminLoginGate } from './components/AdminLoginGate';
import {
  AdminPortalShell,
  type AdminAuditEntry,
  type CaseEditPayload,
  type NewCasePayload,
} from './components/AdminPortalShell';

const STORAGE_KEYS = {
  overrides: 'nanobanana_overrides_v2',
  runs: 'nanobanana_runs_v1',
  tickets: 'nanobanana_takedowns_v1',
  lang: 'nanobanana_lang_v1',
};

interface AdminOverrides {
  statusById: Record<string, CaseStatus>;
  categoryById: Record<string, number>;
  editsById: Record<string, Partial<CaseEditPayload>>;
  addedCases: PromptCase[];
  viewsDelta: Record<string, number>;
  copiesDelta: Record<string, number>;
}

const EMPTY_OVERRIDES: AdminOverrides = {
  statusById: {},
  categoryById: {},
  editsById: {},
  addedCases: [],
  viewsDelta: {},
  copiesDelta: {},
};

const DEFAULT_FILTERS: FilterState = {
  query: '',
  categorySlug: null,
  models: [],
  aspectRatios: [],
  resolutions: [],
  styleTags: [],
  sort: 'latest',
  randomSeed: 42,
};

const PAGE_STEP = 24;

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>(() =>
    loadJson<Language>(STORAGE_KEYS.lang, 'zh'),
  );
  const [route, setRoute] = useState<AppRoute>('explore');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);

  // Admin Bearer session strictly held in React memory (never localStorage/sessionStorage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [auditLog, setAuditLog] = useState<AdminAuditEntry[]>([]);

  const [overrides, setOverrides] = useState<AdminOverrides>(() => {
    const loaded = loadJson<Partial<AdminOverrides>>(STORAGE_KEYS.overrides, EMPTY_OVERRIDES);
    return {
      ...EMPTY_OVERRIDES,
      ...loaded,
      editsById: loaded.editsById || {},
    };
  });
  const [manifest, setManifest] = useState<CatalogManifest | null>(null);
  const [remoteCases, setRemoteCases] = useState<PromptCase[]>([]);
  const [loadedShards, setLoadedShards] = useState(0);

  const [syncRuns, setSyncRuns] = useState<SyncRun[]>(() =>
    loadJson<SyncRun[]>(STORAGE_KEYS.runs, INITIAL_SYNC_RUNS),
  );
  const [tickets, setTickets] = useState<TakedownRequest[]>(() =>
    loadJson<TakedownRequest[]>(STORAGE_KEYS.tickets, []),
  );

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  const appendAudit = (action: string, actorOverride?: string) => {
    const entry: AdminAuditEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      actor: actorOverride || adminSession?.username || 'admin',
      action,
    };
    setAuditLog((prev) => [entry, ...prev].slice(0, 50));
  };

  // Progressively load the 10,200+ GitHub-harvested sharded catalog from /data/
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadShardedCatalog() {
      const mf = await fetchCatalogManifest(controller.signal);
      if (cancelled || !mf) return;

      setManifest(mf);

      if (mf.latestSyncRun) {
        const latestRun = mf.latestSyncRun;
        setSyncRuns((prev) =>
          prev.some((r) => r.id === latestRun.id) ? prev : [latestRun, ...prev],
        );
      }

      if (!Array.isArray(mf.shards) || mf.shards.length === 0) return;

      const firstShard = await fetchCatalogShard(mf.shards[0], controller.signal);
      if (cancelled) return;
      setRemoteCases(firstShard);
      setLoadedShards(1);

      const remaining = mf.shards.slice(1);
      for (let i = 0; i < remaining.length; i += 2) {
        if (cancelled) return;
        const batchNames = remaining.slice(i, i + 2);
        const batchResults = await Promise.all(
          batchNames.map((name) => fetchCatalogShard(name, controller.signal)),
        );
        if (cancelled) return;
        const flattened = batchResults.flat();
        if (flattened.length > 0) {
          setRemoteCases((prev) => [...prev, ...flattened]);
        }
        setLoadedShards((n) => n + batchNames.length);
      }
    }

    loadShardedCatalog();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  // Sync clean SEO pathname (with backward-compatible hash fallback) and ?q= SearchAction query
  useEffect(() => {
    const syncFromLocation = () => {
      const hashPath = window.location.hash.replace(/^#/, '');
      const path = hashPath.startsWith('/') ? hashPath : window.location.pathname;

      if (path.startsWith('/admin')) {
        setRoute('admin');
        setSelectedCategorySlug(null);
      } else if (path.startsWith('/about')) {
        setRoute('about');
        setSelectedCategorySlug(null);
      } else if (path.startsWith('/category/')) {
        const slug = path.replace('/category/', '').split(/[/?#]/)[0];
        setRoute('categories');
        setSelectedCategorySlug(slug || null);
      } else if (path.startsWith('/categories')) {
        setRoute('categories');
        setSelectedCategorySlug(null);
      } else {
        setRoute('explore');
        setSelectedCategorySlug(null);
      }

      const params = new URLSearchParams(window.location.search);
      const q = params.get('q');
      if (q && q.trim().length > 0) {
        setFilters((prev) => (prev.query === q ? prev : { ...prev, query: q }));
      }
    };

    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.overrides, JSON.stringify(overrides));
    } catch {
      // Ignore storage quota issues
    }
  }, [overrides]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.runs, JSON.stringify(syncRuns));
    } catch {
      // Ignore storage quota issues
    }
  }, [syncRuns]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.tickets, JSON.stringify(tickets));
    } catch {
      // Ignore storage quota issues
    }
  }, [tickets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(lang));
      document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    } catch {
      // Ignore storage quota issues
    }
  }, [lang]);

  // Merge user-added cases, curated seed cases, and 10,200+ sharded GitHub cases with compact overrides
  const cases = useMemo(() => {
    const combined = [...overrides.addedCases, ...SEED_CASES, ...remoteCases];
    const hasStatusOverrides = Object.keys(overrides.statusById).length > 0;
    const hasCatOverrides = Object.keys(overrides.categoryById).length > 0;
    const hasEdits = Object.keys(overrides.editsById).length > 0;
    const hasViewDeltas = Object.keys(overrides.viewsDelta).length > 0;
    const hasCopyDeltas = Object.keys(overrides.copiesDelta).length > 0;

    if (!hasStatusOverrides && !hasCatOverrides && !hasEdits && !hasViewDeltas && !hasCopyDeltas) {
      return combined;
    }

    return combined.map((c) => {
      const nextStatus = overrides.statusById[c.id];
      const nextCat = overrides.categoryById[c.id];
      const edit = overrides.editsById[c.id];
      const vDelta = overrides.viewsDelta[c.id] || 0;
      const cDelta = overrides.copiesDelta[c.id] || 0;
      if (
        nextStatus === undefined &&
        nextCat === undefined &&
        !edit &&
        vDelta === 0 &&
        cDelta === 0
      ) {
        return c;
      }
      return {
        ...c,
        ...(edit || {}),
        status: nextStatus ?? edit?.status ?? c.status,
        categoryId: nextCat ?? edit?.categoryId ?? c.categoryId,
        views: c.views + vDelta,
        copies: c.copies + cDelta,
      };
    });
  }, [overrides, remoteCases]);

  const publishedCases = useMemo(
    () => cases.filter((c) => c.status === 'published'),
    [cases],
  );

  const allShardsLoaded =
    manifest !== null && manifest.shards.length > 0 && loadedShards >= manifest.shards.length;

  const categoryCounts = useMemo(() => {
    const map = new Map<number, number>();
    if (!allShardsLoaded && manifest?.categoryCounts) {
      for (const [catKey, count] of Object.entries(manifest.categoryCounts)) {
        map.set(Number(catKey), count);
      }
      for (const item of [...overrides.addedCases, ...SEED_CASES]) {
        const effStatus = overrides.statusById[item.id] ?? item.status;
        if (effStatus !== 'published') continue;
        const effCat = overrides.categoryById[item.id] ?? item.categoryId;
        map.set(effCat, (map.get(effCat) || 0) + 1);
      }
      return map;
    }

    for (const item of publishedCases) {
      map.set(item.categoryId, (map.get(item.categoryId) || 0) + 1);
    }
    return map;
  }, [allShardsLoaded, manifest, overrides, publishedCases]);

  const totalPublishedDisplay = useMemo(() => {
    if (allShardsLoaded || !manifest) return publishedCases.length;
    let sum = 0;
    for (const val of categoryCounts.values()) sum += val;
    return Math.max(publishedCases.length, sum);
  }, [allShardsLoaded, manifest, publishedCases.length, categoryCounts]);

  const effectiveFilters: FilterState = useMemo(() => {
    if (route === 'categories' && selectedCategorySlug) {
      return { ...filters, categorySlug: selectedCategorySlug };
    }
    return filters;
  }, [filters, route, selectedCategorySlug]);

  const filteredCases = useMemo(
    () => filterAndSortCases(cases, effectiveFilters, CATEGORIES),
    [cases, effectiveFilters],
  );

  const activeCase = useMemo(
    () => cases.find((c) => c.id === activeCaseId) || null,
    [cases, activeCaseId],
  );

  const activeCategory = useMemo(
    () =>
      selectedCategorySlug
        ? CATEGORIES.find((c) => c.slug === selectedCategorySlug) || null
        : null,
    [selectedCategorySlug],
  );

  // Dynamically update document title, meta description, canonical URL, OG/Twitter cards & JSON-LD
  useEffect(() => {
    applySeoToDocument({
      origin: window.location.origin,
      route,
      lang,
      totalPublished: totalPublishedDisplay,
      category: activeCategory,
      activeCase: route === 'admin' ? null : activeCase,
    });
  }, [route, lang, totalPublishedDisplay, activeCategory, activeCase]);

  const pushCleanUrl = (nextPath: string) => {
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const handleNavigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (nextRoute !== 'categories') {
      setSelectedCategorySlug(null);
    }
    pushCleanUrl(buildRoutePath(nextRoute, null));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategorySlug = (slug: string | null) => {
    setSelectedCategorySlug(slug);
    setVisibleLimit(PAGE_STEP);
    pushCleanUrl(buildRoutePath('categories', slug));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCase = (item: PromptCase) => {
    setActiveCaseId(item.id);
    setOverrides((prev) => ({
      ...prev,
      viewsDelta: {
        ...prev.viewsDelta,
        [item.id]: (prev.viewsDelta[item.id] || 0) + 1,
      },
    }));
  };

  const handleCopyPrompt = (item: PromptCase) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(item.promptText).catch(() => {});
    }
    setCopiedId(item.id);
    setOverrides((prev) => ({
      ...prev,
      copiesDelta: {
        ...prev.copiesDelta,
        [item.id]: (prev.copiesDelta[item.id] || 0) + 1,
      },
    }));
    window.setTimeout(() => {
      setCopiedId((current) => (current === item.id ? null : current));
    }, 1800);
  };

  const handleSelectTagFromModal = (tag: string) => {
    setRoute('explore');
    setSelectedCategorySlug(null);
    pushCleanUrl('/');
    setFilters((prev) => ({
      ...prev,
      styleTags: prev.styleTags.includes(tag) ? prev.styleTags : [...prev.styleTags, tag],
    }));
  };

  const handleAdminAuthenticated = (session: AdminSession) => {
    setAdminSession(session);
    appendAudit(`Signed in (${session.mode})`, session.username);
  };

  const handleAdminLogout = async () => {
    if (adminSession) {
      await logoutAdmin(adminSession.token);
    }
    setAdminSession(null);
  };

  const handleRunIncrementalSync = () => {
    const now = new Date();
    const addedCases: PromptCase[] = [];
    let added = 0;
    let variants = 0;
    let duplicates = 0;
    let filtered = 0;
    const errors: string[] = [];

    const workingPool = cases.slice(0, 600);

    INCREMENTAL_SYNC_CANDIDATES.forEach((candidate, idx) => {
      const gate = evaluateQualityGate({
        promptText: candidate.promptText,
        width: candidate.width,
        height: candidate.height,
        phash: candidate.phash,
        sourceUrl: candidate.source.url,
      });

      if (!gate.passed) {
        filtered += 1;
        errors.push(`${candidate.titleEn}: ${gate.reasons[0]}`);
        return;
      }

      const dedup = checkDuplicate(
        {
          promptText: candidate.promptText,
          width: candidate.width,
          height: candidate.height,
          phash: candidate.phash,
          sourceUrl: candidate.source.url,
        },
        workingPool,
      );

      if (dedup.action === 'skip') {
        duplicates += 1;
        return;
      }

      const created: PromptCase = {
        ...candidate,
        id: `nb-sync-${now.getTime().toString().slice(-5)}-${idx + 1}`,
        simhash: dedup.simhash,
        status: 'pending',
        variantOf: dedup.variantOf ?? null,
        views: 0,
        copies: 0,
        publishedAt: now.toISOString(),
        createdAt: now.toISOString(),
      };

      workingPool.unshift(created);
      addedCases.push(created);
      if (dedup.action === 'variant') {
        variants += 1;
      } else {
        added += 1;
      }
    });

    const newRun: SyncRun = {
      id: `run-${now.toISOString().replace(/[-:T]/g, '').slice(0, 12)}`,
      trigger: 'manual',
      startedAt: now.toISOString(),
      durationSec: 4,
      casesNew: added,
      casesVariant: variants,
      casesDup: duplicates,
      casesFiltered: filtered,
      successRate: 100,
      sourceStats: [
        {
          source: 'GitHub Open-Source Repos (incremental batch)',
          type: 'github',
          fetched: INCREMENTAL_SYNC_CANDIDATES.length,
          accepted: added + variants,
          duplicates,
          failed: filtered,
        },
      ],
      errorTop: errors,
    };

    if (addedCases.length > 0) {
      setOverrides((prev) => ({
        ...prev,
        addedCases: [...addedCases, ...prev.addedCases],
      }));
    }
    setSyncRuns((prev) => [newRun, ...prev]);
    appendAudit(`Ran incremental sync (+${added} new, ${variants} variant, ${duplicates} dup)`);

    return { added, variants, duplicates, filtered };
  };

  const handleCreateCase = (payload: NewCasePayload) => {
    const now = new Date().toISOString();
    const simhash = computeSimHash64(payload.promptText);
    const created: PromptCase = {
      id: `bg-admin-${Date.now().toString().slice(-6)}`,
      titleZh: payload.titleZh,
      titleEn: payload.titleEn,
      imageUrl: payload.imageUrl || undefined,
      artworkPreset: payload.imageUrl ? undefined : 'typography-specimen',
      width: 1024,
      height: payload.aspectRatio === '3:4' ? 1365 : payload.aspectRatio === '16:9' ? 576 : 1024,
      aspectRatio: payload.aspectRatio,
      resolution: payload.resolution,
      phash: simhash,
      simhash,
      promptText: payload.promptText,
      promptLang: /[\u4e00-\u9fff]/.test(payload.promptText) ? 'zh' : 'en',
      categoryId: payload.categoryId,
      styleTags: payload.styleTags,
      model: payload.model,
      source: {
        type: 'prompt_site',
        siteName: 'BananaGallery.art Editorial',
        url: payload.sourceUrl,
        author: payload.author,
        capturedAt: now,
      },
      qualityScore: 96,
      status: payload.status,
      hasC2pa: payload.model !== 'nano-banana-2.1',
      views: 0,
      copies: 0,
      publishedAt: now,
      createdAt: now,
    };

    setOverrides((prev) => ({
      ...prev,
      addedCases: [created, ...prev.addedCases],
    }));
    appendAudit(`Created case ${created.id} (${created.titleZh})`);
  };

  const handleEditCase = (caseId: string, patch: CaseEditPayload) => {
    setOverrides((prev) => ({
      ...prev,
      statusById: { ...prev.statusById, [caseId]: patch.status },
      categoryById: { ...prev.categoryById, [caseId]: patch.categoryId },
      editsById: { ...prev.editsById, [caseId]: patch },
    }));
    appendAudit(`Edited case ${caseId}`);
  };

  const handleApproveCase = (caseId: string) => {
    setOverrides((prev) => ({
      ...prev,
      statusById: { ...prev.statusById, [caseId]: 'published' },
    }));
    appendAudit(`Published case ${caseId}`);
  };

  const handleApproveAllPending = (): number => {
    const pendingIds = cases.filter((c) => c.status === 'pending').map((c) => c.id);
    if (pendingIds.length === 0) return 0;
    const patch: Record<string, CaseStatus> = {};
    for (const id of pendingIds) patch[id] = 'published';
    setOverrides((prev) => ({
      ...prev,
      statusById: { ...prev.statusById, ...patch },
    }));
    appendAudit(`Bulk approved ${pendingIds.length} pending cases`);
    return pendingIds.length;
  };

  const handleRejectCase = (caseId: string) => {
    setOverrides((prev) => ({
      ...prev,
      statusById: { ...prev.statusById, [caseId]: 'archived' },
    }));
    appendAudit(`Archived case ${caseId}`);
  };

  const handleUpdateCategory = (caseId: string, categoryId: number) => {
    setOverrides((prev) => ({
      ...prev,
      categoryById: { ...prev.categoryById, [caseId]: categoryId },
    }));
    appendAudit(`Changed category of ${caseId} to #${categoryId}`);
  };

  const handleBatchRecategorize = (tag: string, targetCategoryId: number): number => {
    const normalized = tag.toLowerCase();
    const updates: Record<string, number> = {};
    let updated = 0;

    for (const c of cases) {
      if (c.styleTags.some((tItem) => tItem.toLowerCase() === normalized)) {
        updates[c.id] = targetCategoryId;
        updated += 1;
      }
    }

    if (updated > 0) {
      setOverrides((prev) => ({
        ...prev,
        categoryById: { ...prev.categoryById, ...updates },
      }));
      appendAudit(`Batch moved ${updated} cases with #${normalized} to category #${targetCategoryId}`);
    }
    return updated;
  };

  const handleSubmitTakedown = (
    req: Omit<TakedownRequest, 'id' | 'submittedAt' | 'status'>,
  ) => {
    const next: TakedownRequest = {
      ...req,
      id: `TD-${Date.now().toString().slice(-6)}`,
      submittedAt: new Date().toISOString(),
      status: 'received',
    };
    setTickets((prev) => [next, ...prev]);
  };

  const handleUpdateTicketStatus = (ticketId: string, status: TakedownRequest['status']) => {
    setTickets((prev) =>
      prev.map((tk) => (tk.id === ticketId ? { ...tk, status } : tk)),
    );
    appendAudit(`Updated takedown ticket ${ticketId} -> ${status}`);
  };

  // ISOLATED BACKEND ADMIN SYSTEM (/admin): completely decoupled from public gallery UI
  if (route === 'admin') {
    if (!adminSession) {
      return (
        <AdminLoginGate
          lang={lang}
          onAuthenticated={handleAdminAuthenticated}
          onBackToSite={() => handleNavigate('explore')}
          onToggleLang={() => setLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
        />
      );
    }

    return (
      <AdminPortalShell
        lang={lang}
        session={adminSession}
        cases={cases}
        categories={CATEGORIES}
        syncRuns={syncRuns}
        tickets={tickets}
        auditLog={auditLog}
        onToggleLang={() => setLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
        onBackToSite={() => handleNavigate('explore')}
        onLogout={handleAdminLogout}
        onRunIncrementalSync={handleRunIncrementalSync}
        onCreateCase={handleCreateCase}
        onEditCase={handleEditCase}
        onApproveCase={handleApproveCase}
        onApproveAllPending={handleApproveAllPending}
        onRejectCase={handleRejectCase}
        onUpdateCategory={handleUpdateCategory}
        onBatchRecategorize={handleBatchRecategorize}
        onUpdateTicketStatus={handleUpdateTicketStatus}
      />
    );
  }

  // PUBLIC GALLERY APPLICATION (Zero links or references to /admin)
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-zinc-950">
      <Header
        lang={lang}
        route={route}
        onNavigate={handleNavigate}
        onToggleLang={() => setLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {route === 'explore' && (
          <div className="space-y-8">
            {/* Editorial Gallery Hero */}
            <section className="space-y-6 pb-8 border-b border-zinc-200">
              <div className="max-w-3xl space-y-3">
                <p className="text-xs font-medium text-zinc-500">{t.hero.kicker}</p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 leading-[1.14] text-balance">
                  {lang === 'zh' ? (
                    <>
                      发现可复用的 <span className="whitespace-nowrap">Nano Banana</span> 提示词灵感
                    </>
                  ) : (
                    <>
                      Discover Reusable <span className="whitespace-nowrap">Nano Banana</span> Image Prompts
                    </>
                  )}
                </h1>
                <p className="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-2xl">
                  {t.hero.subtitle}
                </p>
              </div>

              {/* 4-column Full-Width Key Index Strip (Spec §1.4) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2">
                <div className="border-t border-zinc-200 pt-3">
                  <p className="text-xs text-zinc-500">{t.hero.statsCases}</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-zinc-950 mt-0.5">
                    {totalPublishedDisplay.toLocaleString()}{' '}
                    <span className="text-xs font-normal text-zinc-500">
                      {lang === 'zh' ? '已入库' : 'live'}
                    </span>
                  </p>
                </div>
                <div className="border-t border-zinc-200 pt-3">
                  <p className="text-xs text-zinc-500">{t.hero.statsCoverage}</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-zinc-950 mt-0.5">
                    100.0%
                  </p>
                </div>
                <div className="border-t border-zinc-200 pt-3">
                  <p className="text-xs text-zinc-500">{t.hero.statsCadence}</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-zinc-950 mt-0.5">
                    ~500 / 4h
                  </p>
                </div>
                <div className="border-t border-zinc-200 pt-3">
                  <p className="text-xs text-zinc-500">{t.hero.statsModels}</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-zinc-950 mt-0.5">
                    NB3 · Pro · 2.1
                  </p>
                </div>
              </div>
            </section>

            {/* Search + 12 Categories + Multi-Facet Filters */}
            <FilterBar
              lang={lang}
              categories={CATEGORIES}
              categoryCounts={categoryCounts}
              filters={filters}
              totalMatching={filteredCases.length}
              onChange={(next) => {
                setFilters(next);
                setVisibleLimit(PAGE_STEP);
              }}
              onReset={() => {
                setFilters(DEFAULT_FILTERS);
                setVisibleLimit(PAGE_STEP);
              }}
            />

            {/* Masonry Waterfall Gallery */}
            <MasonryGallery
              lang={lang}
              cases={filteredCases}
              categories={CATEGORIES}
              visibleLimit={visibleLimit}
              copiedId={copiedId}
              onSelectCase={handleSelectCase}
              onCopyPrompt={handleCopyPrompt}
              onLoadMore={() => setVisibleLimit((n) => n + PAGE_STEP)}
              onResetFilters={() => {
                setFilters(DEFAULT_FILTERS);
                setVisibleLimit(PAGE_STEP);
              }}
            />
          </div>
        )}

        {route === 'categories' && (
          <CategoryDirectoryView
            lang={lang}
            categories={CATEGORIES}
            selectedSlug={selectedCategorySlug}
            allPublishedCases={publishedCases}
            filteredCases={filteredCases}
            categoryCounts={categoryCounts}
            filters={effectiveFilters}
            copiedId={copiedId}
            visibleLimit={visibleLimit}
            onSelectCategorySlug={handleSelectCategorySlug}
            onFilterChange={(next) => {
              setFilters(next);
              setVisibleLimit(PAGE_STEP);
            }}
            onResetFilters={() => {
              setFilters({ ...DEFAULT_FILTERS, categorySlug: selectedCategorySlug });
              setVisibleLimit(PAGE_STEP);
            }}
            onSelectCase={handleSelectCase}
            onCopyPrompt={handleCopyPrompt}
            onLoadMore={() => setVisibleLimit((n) => n + PAGE_STEP)}
          />
        )}

        {route === 'about' && (
          <AboutComplianceView
            lang={lang}
            tickets={tickets}
            onSubmitTakedown={handleSubmitTakedown}
          />
        )}
      </main>

      {/* Quiet Editorial Footer (Public links only) */}
      <footer className="border-t border-zinc-200 bg-white mt-16">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-zinc-500">
          <p>{t.footer.disclaimer}</p>
          <div className="flex items-center gap-4">
            <a
              href="/categories"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate('categories');
              }}
              className="hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
            >
              {t.nav.categories}
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate('about');
              }}
              className="hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
            >
              {t.nav.about}
            </a>
            <span>BananaGallery.art</span>
          </div>
        </div>
      </footer>

      {/* Case Detail Lightbox Modal */}
      <CaseDetailModal
        lang={lang}
        item={activeCase}
        allCases={cases}
        categories={CATEGORIES}
        copiedId={copiedId}
        onClose={() => setActiveCaseId(null)}
        onCopyPrompt={handleCopyPrompt}
        onSelectCase={handleSelectCase}
        onSelectTag={handleSelectTagFromModal}
      />
    </div>
  );
}
