import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUp, Box, Check } from 'lucide-react';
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
  fetchPromptShardById,
  type CatalogManifest,
} from './lib/catalogLoader';
import { applySeoToDocument, buildRoutePath } from './lib/seo';
import { getCurrentSiteBrand } from './lib/siteBrand';
import { logoutAdmin, type AdminSession } from './lib/adminAuth';
import {
  fetchMemberMe,
  logoutMember,
  syncMemberBookmarks,
  type MemberSession,
  type MemberUser,
} from './lib/growthApi';
import { track } from './lib/track';
import {
  loadOrCreateTasteProfile,
  recordTasteSignal,
  saveTasteProfile,
  type TasteSignal,
  type VisitorTasteProfile,
} from './lib/personalization';
import { Header, type AppRoute } from './components/Header';
import { HeroShowcase } from './components/HeroShowcase';
import { FilterBar } from './components/FilterBar';
import { MasonryGallery } from './components/MasonryGallery';
import { CaseDetailModal } from './components/CaseDetailModal';
import { ProvenanceDiagram } from './components/ProvenanceDiagram';
import { CategoryDirectoryView } from './components/CategoryDirectoryView';
import { AboutComplianceView } from './components/AboutComplianceView';
import { LegalDocumentView } from './components/LegalDocumentView';
import { PricingView } from './components/PricingView';
import { LoginView } from './components/LoginView';
import { AccountView } from './components/AccountView';
import { NewsletterForm } from './components/NewsletterForm';
import { AdminLoginGate } from './components/AdminLoginGate';
import {
  getDynamicThemeColor,
  loadOfflineBookmarkSnapshots,
  mergeOfflineBookmarkSnapshots,
  saveOfflineBookmarkSnapshots,
} from './lib/pwa';
import {
  MobileInstallBanner,
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallPrompt';
import { MobileBottomNav } from './components/MobileBottomNav';
import {
  AdminPortalShell,
  type AdminAuditEntry,
  type CaseEditPayload,
  type NewCasePayload,
} from './components/AdminPortalShell';

// Lazy-load Three.js 3D Architectural Pavilion so homepage JS excludes the ~500 KB WebGL engine
const Pavilion3DView = lazy(() =>
  import('./components/Pavilion3DView').then((m) => ({ default: m.Pavilion3DView })),
);

const VideoGalleryView = lazy(() =>
  import('./components/VideoGalleryView').then((m) => ({ default: m.VideoGalleryView })),
);

class PavilionErrorBoundary extends Component<
  { lang: Language; onExit: () => void; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { lang: Language; onExit: () => void; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      const isZh = this.props.lang === 'zh';
      return (
        <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full p-6 rounded-2xl bg-[#181920] border border-white/12 space-y-4 text-center">
            <h1 className="font-display text-lg font-bold">
              {isZh ? '3D 展馆暂不可用' : '3D Pavilion Temporarily Unavailable'}
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {isZh
                ? '3D 模块加载异常，已自动隔离故障，不影响主站提示词检索与复制功能。'
                : 'The isolated 3D pavilion encountered an error. Core gallery search and copy features remain unaffected.'}
            </p>
            <button
              type="button"
              onClick={this.props.onExit}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-[#F5C400] text-zinc-950 cursor-pointer"
            >
              {isZh ? '返回二维画廊' : 'Return to Gallery'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const STORAGE_KEYS = {
  overrides: 'nanobanana_overrides_v2',
  runs: 'nanobanana_runs_v1',
  tickets: 'nanobanana_takedowns_v1',
  lang: 'nanobanana_lang_v1',
  saved: 'nanobanana_saved_v1',
  theme: 'nanobanana_theme_v1',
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
  contentType: 'all',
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

interface ParsedBrowserLocation {
  route: AppRoute;
  selectedCategorySlug: string | null;
  activeCaseId: string | null;
  langParam: Language | null;
  queryParam: string;
  magicLinkToken: string | null;
  reportId: string | null;
}

function parseBrowserLocation(): ParsedBrowserLocation {
  if (typeof window === 'undefined') {
    return {
      route: 'explore',
      selectedCategorySlug: null,
      activeCaseId: null,
      langParam: null,
      queryParam: '',
      magicLinkToken: null,
      reportId: null,
    };
  }
  const hashPath = window.location.hash.replace(/^#/, '');
  const path = hashPath.startsWith('/') ? hashPath : window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const rawLang = params.get('lang');
  const langParam: Language | null = rawLang === 'en' || rawLang === 'zh' ? rawLang : null;
  const queryParam = params.get('q')?.trim() || '';

  if (path.startsWith('/admin')) {
    return { route: 'admin', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/3d')) {
    return { route: 'pavilion', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/videos')) {
    return { route: 'videos', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/pricing')) {
    return { route: 'pricing', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/login')) {
    return { route: 'login', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: params.get('t') || null, reportId: null };
  }
  if (path.startsWith('/account')) {
    return { route: 'account', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/prompt/')) {
    const rawId = decodeURIComponent(path.slice('/prompt/'.length).split(/[/?#]/)[0] || '');
    return { route: 'explore', selectedCategorySlug: null, activeCaseId: rawId || null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/about')) {
    return { route: 'about', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: params.get('report') || null };
  }
  if (path.startsWith('/terms')) {
    return { route: 'terms', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/privacy')) {
    return { route: 'privacy', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/aup')) {
    return { route: 'aup', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/category/')) {
    const slug = path.replace('/category/', '').split(/[/?#]/)[0];
    return { route: 'categories', selectedCategorySlug: slug || null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  if (path.startsWith('/categories')) {
    return { route: 'categories', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
  }
  return { route: 'explore', selectedCategorySlug: null, activeCaseId: null, langParam, queryParam, magicLinkToken: null, reportId: null };
}

export default function App() {
  const initialLoc = useMemo(() => parseBrowserLocation(), []);

  const [lang, setLang] = useState<Language>(
    () => initialLoc.langParam ?? loadJson<Language>(STORAGE_KEYS.lang, 'zh'),
  );
  const [route, setRoute] = useState<AppRoute>(initialLoc.route);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(
    initialLoc.selectedCategorySlug,
  );

  // Admin Bearer session strictly held in React memory (never localStorage/sessionStorage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [auditLog, setAuditLog] = useState<AdminAuditEntry[]>([]);

  // Member session (Magic Link auth) — restored via HttpOnly cookie on mount; Bearer token in memory
  const [memberUser, setMemberUser] = useState<MemberUser | null>(null);
  const [memberToken, setMemberToken] = useState<string | null>(null);
  const [magicLinkToken, setMagicLinkToken] = useState<string | null>(initialLoc.magicLinkToken);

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
  const shardLoadingRef = useRef(false);
  const loadedShardNamesRef = useRef<Set<string>>(new Set());

  const [syncRuns, setSyncRuns] = useState<SyncRun[]>(() =>
    loadJson<SyncRun[]>(STORAGE_KEYS.runs, INITIAL_SYNC_RUNS),
  );
  const [tickets, setTickets] = useState<TakedownRequest[]>(() =>
    loadJson<TakedownRequest[]>(STORAGE_KEYS.tickets, []),
  );

  const [filters, setFilters] = useState<FilterState>(() =>
    initialLoc.queryParam ? { ...DEFAULT_FILTERS, query: initialLoc.queryParam } : DEFAULT_FILTERS,
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(initialLoc.activeCaseId);
  const [reportPrefill, setReportPrefill] = useState<{ caseId: string; sourceUrl: string } | null>(
    () =>
      initialLoc.reportId
        ? {
            caseId: initialLoc.reportId,
            sourceUrl: `${getCurrentSiteBrand().origin}/prompt/${encodeURIComponent(initialLoc.reportId)}`,
          }
        : null,
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showCopyNewsletterNudge, setShowCopyNewsletterNudge] = useState(false);
  const [savedIdList, setSavedIdList] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.saved, []),
  );
  const [savedSnapshots, setSavedSnapshots] = useState<Record<string, PromptCase>>(() =>
    loadOfflineBookmarkSnapshots(),
  );
  const [savedOnly, setSavedOnly] = useState(false);
  const [desktopCols, setDesktopCols] = useState<4 | 5>(5);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    loadJson<'light' | 'dark'>(STORAGE_KEYS.theme, 'light'),
  );
  const [tasteProfile, setTasteProfile] = useState<VisitorTasteProfile>(() =>
    loadOrCreateTasteProfile(),
  );
  const [showBackToTop, setShowBackToTop] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const gallerySectionRef = useRef<HTMLDivElement | null>(null);
  const footerNewsletterRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const savedIds = useMemo(() => new Set(savedIdList), [savedIdList]);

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

  // Restore member session from HttpOnly cookie if already signed in
  useEffect(() => {
    fetchMemberMe().then((u) => {
      if (u) {
        setMemberUser(u);
        if (u.bookmarks.length > 0) {
          setSavedIdList((prev) => Array.from(new Set([...prev, ...u.bookmarks])));
        }
      }
    });
  }, []);

  // Load ONLY catalog-manifest + shard-00 on initial mount (~400 KB instead of 13 MB!)
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadInitialCatalog() {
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

      const firstShard = await fetchCatalogShard(mf.shards[0], controller.signal, mf.generatedAt);
      if (cancelled) return;
      loadedShardNamesRef.current.add(mf.shards[0]);
      setRemoteCases((prev) => {
        if (prev.length === 0) return firstShard;
        const seen = new Set(prev.map((c) => c.id));
        const unique = firstShard.filter((c) => !seen.has(c.id));
        return unique.length > 0 ? [...firstShard, ...prev.filter((c) => !firstShard.some((f) => f.id === c.id))] : prev;
      });
      setLoadedShards(1);
    }

    loadInitialCatalog();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  // O(1) targeted single-shard hydration for /prompt/:id deep links (avoids downloading 60 shards / ~70 MB)
  useEffect(() => {
    if (!activeCaseId) return;
    if (
      SEED_CASES.some((s) => s.id === activeCaseId) ||
      overrides.addedCases.some((c) => c.id === activeCaseId) ||
      remoteCases.some((c) => c.id === activeCaseId) ||
      Boolean(savedSnapshots[activeCaseId])
    ) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    fetchPromptShardById(activeCaseId, manifest?.generatedAt, controller.signal).then(
      ({ shardName, cases: fetchedCases }) => {
        if (cancelled || !shardName || fetchedCases.length === 0) return;
        loadedShardNamesRef.current.add(shardName);
        setRemoteCases((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          const unique = fetchedCases.filter((c) => !seen.has(c.id));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
      },
    );

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeCaseId, manifest?.generatedAt, overrides.addedCases, remoteCases, savedSnapshots]);

  // Load remaining shards progressively ONLY on demand (search, filter, category, load more, or admin)
  const ensureRemainingShardsLoaded = useCallback(async () => {
    if (!manifest || shardLoadingRef.current || loadedShards >= manifest.shards.length) return;
    shardLoadingRef.current = true;
    try {
      const remaining = manifest.shards
        .slice(Math.max(1, loadedShards))
        .filter((name) => !loadedShardNamesRef.current.has(name));
      for (let i = 0; i < remaining.length; i += 3) {
        const batchNames = remaining.slice(i, i + 3);
        const batchResults = await Promise.all(
          batchNames.map((name) => fetchCatalogShard(name, undefined, manifest.generatedAt)),
        );
        batchNames.forEach((name) => loadedShardNamesRef.current.add(name));
        const flattened = batchResults.flat();
        if (flattened.length > 0) {
          setRemoteCases((prev) => {
            const seen = new Set(prev.map((c) => c.id));
            const unique = flattened.filter((c) => !seen.has(c.id));
            return unique.length > 0 ? [...prev, ...unique] : prev;
          });
        }
        setLoadedShards((n) => Math.min(manifest.shards.length, n + batchNames.length));
      }
      setLoadedShards(manifest.shards.length);
    } finally {
      shardLoadingRef.current = false;
    }
  }, [manifest, loadedShards]);

  // Trigger on-demand shard hydration when searching, filtering, browsing categories/admin, or loading deeper pagination
  useEffect(() => {
    if (!manifest || loadedShards === 0 || loadedShards >= manifest.shards.length) return;
    const needsFullCatalog =
      filters.query.trim().length > 0 ||
      filters.categorySlug !== null ||
      filters.models.length > 0 ||
      filters.aspectRatios.length > 0 ||
      filters.resolutions.length > 0 ||
      filters.styleTags.length > 0 ||
      (filters.contentType !== undefined && filters.contentType !== 'all') ||
      route === 'categories' ||
      route === 'admin' ||
      visibleLimit > 600;

    if (needsFullCatalog) {
      ensureRemainingShardsLoaded();
    }
  }, [
    manifest,
    loadedShards,
    filters,
    route,
    visibleLimit,
    ensureRemainingShardsLoaded,
  ]);

  // Sync clean SEO pathname (/prompt/:id, /category/:slug, /categories, /3d, /pricing, /login, /account, /about, /admin), ?q=, and ?lang= on popstate/hashchange
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseBrowserLocation();
      setRoute(parsed.route);
      setSelectedCategorySlug(parsed.selectedCategorySlug);
      setActiveCaseId(parsed.activeCaseId);
      if (parsed.route === 'login') {
        setMagicLinkToken(parsed.magicLinkToken);
      }
      if (parsed.route === 'about' && parsed.reportId) {
        setReportPrefill({
          caseId: parsed.reportId,
          sourceUrl: `${getCurrentSiteBrand().origin}/prompt/${encodeURIComponent(parsed.reportId)}`,
        });
      }
      if (parsed.queryParam.length > 0) {
        setFilters((prev) =>
          prev.query === parsed.queryParam ? prev : { ...prev, query: parsed.queryParam },
        );
      }
      if (parsed.langParam) {
        setLang(parsed.langParam);
      }
    };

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

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(savedIdList));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedIdList]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
      const root = document.documentElement;
      if (theme === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      const themeColorMeta = document.querySelector('meta[name="theme-color"]');
      if (themeColorMeta) {
        themeColorMeta.setAttribute('content', getDynamicThemeColor(theme));
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [theme]);

  // Keep a bounded offline cache of bookmarked prompts so Saved works even without network
  useEffect(() => {
    const loadedPool = [...overrides.addedCases, ...SEED_CASES, ...remoteCases];
    setSavedSnapshots((prev) => {
      const next = mergeOfflineBookmarkSnapshots(prev, savedIdList, loadedPool);
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (
        prevKeys.length === nextKeys.length &&
        nextKeys.every((k) => prev[k] === next[k])
      ) {
        return prev;
      }
      saveOfflineBookmarkSnapshots(next);
      return next;
    });
  }, [savedIdList, remoteCases, overrides.addedCases]);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 900);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global '/' shortcut to focus the gallery search input on public routes
  useEffect(() => {
    if (route === 'admin') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route]);

  // Merge user-added cases, curated seed cases, sharded cases, and offline-cached bookmarks
  const cases = useMemo(() => {
    const base = [...overrides.addedCases, ...SEED_CASES, ...remoteCases];
    const existingIds = new Set(base.map((c) => c.id));
    const offlineOnlySaved: PromptCase[] = [];
    for (const id of savedIdList) {
      if (!existingIds.has(id) && savedSnapshots[id]) {
        offlineOnlySaved.push(savedSnapshots[id]);
        existingIds.add(id);
      }
    }
    const combined = offlineOnlySaved.length > 0 ? [...base, ...offlineOnlySaved] : base;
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
    if (allShardsLoaded) return publishedCases.length;
    if (!manifest) return Math.max(publishedCases.length, 80160);
    let sum = 0;
    for (const val of categoryCounts.values()) sum += val;
    return Math.max(publishedCases.length, sum);
  }, [allShardsLoaded, manifest, publishedCases.length, categoryCounts]);

  const nb3CountDisplay = useMemo(() => {
    const liveNb3 = publishedCases.filter((c) => c.model === 'nano-banana-3').length;
    if (allShardsLoaded) return liveNb3;
    if (!manifest?.modelCounts) return Math.max(liveNb3, 54312);
    const manifestNb3 = manifest.modelCounts['nano-banana-3'] || 0;
    const seedNb3 = [...overrides.addedCases, ...SEED_CASES].filter(
      (c) => (overrides.statusById[c.id] ?? c.status) === 'published' && c.model === 'nano-banana-3',
    ).length;
    return Math.max(liveNb3, manifestNb3 + seedNb3);
  }, [allShardsLoaded, manifest, overrides, publishedCases]);

  const effectiveFilters: FilterState = useMemo(() => {
    if (route === 'categories' && selectedCategorySlug) {
      return { ...filters, categorySlug: selectedCategorySlug };
    }
    return filters;
  }, [filters, route, selectedCategorySlug]);

  const filteredCases = useMemo(() => {
    const base = filterAndSortCases(cases, effectiveFilters, CATEGORIES);
    if (savedOnly && route === 'explore') {
      return base.filter((c) => savedIds.has(c.id));
    }
    return base;
  }, [cases, effectiveFilters, savedOnly, savedIds, route]);

  // Display full catalog count (80,160) before remaining shards hydrate when unfiltered
  const displayTotalMatching = useMemo(() => {
    if (allShardsLoaded || savedOnly) return filteredCases.length;
    const hasContentTypeFilter =
      effectiveFilters.contentType !== undefined && effectiveFilters.contentType !== 'all';
    const hasGranularFilter =
      effectiveFilters.query.trim().length > 0 ||
      effectiveFilters.models.length > 0 ||
      effectiveFilters.aspectRatios.length > 0 ||
      effectiveFilters.resolutions.length > 0 ||
      effectiveFilters.styleTags.length > 0 ||
      hasContentTypeFilter;
    if (!hasGranularFilter) {
      if (effectiveFilters.categorySlug) {
        const cat = CATEGORIES.find((c) => c.slug === effectiveFilters.categorySlug);
        if (cat) return Math.max(filteredCases.length, categoryCounts.get(cat.id) || 0);
      }
      return Math.max(filteredCases.length, totalPublishedDisplay);
    }
    if (
      hasContentTypeFilter &&
      effectiveFilters.query.trim().length === 0 &&
      !effectiveFilters.categorySlug &&
      effectiveFilters.models.length === 0 &&
      effectiveFilters.aspectRatios.length === 0 &&
      effectiveFilters.resolutions.length === 0 &&
      effectiveFilters.styleTags.length === 0 &&
      manifest?.contentTypeCounts &&
      effectiveFilters.contentType &&
      effectiveFilters.contentType !== 'all'
    ) {
      const manifestCount = manifest.contentTypeCounts[effectiveFilters.contentType];
      if (typeof manifestCount === 'number') {
        return Math.max(filteredCases.length, manifestCount);
      }
    }
    if (
      !hasContentTypeFilter &&
      effectiveFilters.query.trim().length === 0 &&
      !effectiveFilters.categorySlug &&
      effectiveFilters.aspectRatios.length === 0 &&
      effectiveFilters.resolutions.length === 0 &&
      effectiveFilters.styleTags.length === 0 &&
      effectiveFilters.models.length === 1 &&
      effectiveFilters.models[0] === 'nano-banana-3'
    ) {
      return Math.max(filteredCases.length, nb3CountDisplay);
    }
    return filteredCases.length;
  }, [
    allShardsLoaded,
    savedOnly,
    filteredCases.length,
    effectiveFilters,
    categoryCounts,
    totalPublishedDisplay,
    nb3CountDisplay,
    manifest,
  ]);

  const handleRecordTaste = (signal: TasteSignal) => {
    setTasteProfile((prev) => {
      const next = recordTasteSignal(prev, signal);
      saveTasteProfile(next);
      return next;
    });
  };

  const handleToggleSave = (caseId: string) => {
    const isAlreadySaved = savedIds.has(caseId);
    setSavedIdList((prev) =>
      prev.includes(caseId) ? prev.filter((id) => id !== caseId) : [caseId, ...prev],
    );
    if (!isAlreadySaved) {
      const target = cases.find((c) => c.id === caseId);
      if (target) {
        handleRecordTaste({
          categoryId: target.categoryId,
          model: target.model,
          caseId: target.id,
          weight: 5,
        });
      }
    }
  };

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

  // Dynamically update document title, meta description, canonical URL, hreflang, OG/Twitter cards & JSON-LD
  useEffect(() => {
    const currentPath = window.location.pathname;
    const isKnownHtmlPath =
      currentPath === '/' ||
      currentPath.startsWith('/admin') ||
      currentPath.startsWith('/3d') ||
      currentPath.startsWith('/videos') ||
      currentPath.startsWith('/pricing') ||
      currentPath.startsWith('/login') ||
      currentPath.startsWith('/account') ||
      currentPath.startsWith('/prompt/') ||
      currentPath.startsWith('/about') ||
      currentPath.startsWith('/terms') ||
      currentPath.startsWith('/privacy') ||
      currentPath.startsWith('/aup') ||
      currentPath.startsWith('/category/') ||
      currentPath.startsWith('/categories');
    if (!isKnownHtmlPath) {
      return;
    }
    // Preserve Edge-SSR /prompt/:id canonical, title & JSON-LD while the deep-linked prompt shard is hydrating (or on 404)
    if (route !== 'admin' && activeCaseId && !activeCase) {
      return;
    }
    if (route === 'categories' && selectedCategorySlug && !activeCategory) {
      return;
    }
    const seoCategory =
      route !== 'admin' && activeCase
        ? CATEGORIES.find((c) => c.id === activeCase.categoryId) || activeCategory
        : activeCategory;
    applySeoToDocument({
      origin: window.location.origin,
      route,
      lang,
      totalPublished: totalPublishedDisplay,
      category: seoCategory,
      activeCase: route === 'admin' ? null : activeCase,
    });
  }, [route, lang, totalPublishedDisplay, activeCategory, selectedCategorySlug, activeCase, activeCaseId]);

  const pushCleanUrl = (nextPath: string) => {
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState({}, '', nextPath);
    }
  };

  const handleNavigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    setActiveCaseId(null);
    if (nextRoute !== 'categories') {
      setSelectedCategorySlug(null);
    }
    pushCleanUrl(buildRoutePath(nextRoute, null));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategorySlug = (slug: string | null) => {
    setSelectedCategorySlug(slug);
    setActiveCaseId(null);
    setVisibleLimit(PAGE_STEP);
    if (slug) {
      const cat = CATEGORIES.find((c) => c.slug === slug);
      if (cat) handleRecordTaste({ categoryId: cat.id, weight: 3 });
    }
    pushCleanUrl(buildRoutePath('categories', slug));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCase = (item: PromptCase) => {
    setActiveCaseId(item.id);
    pushCleanUrl(buildRoutePath(route, selectedCategorySlug, item.id));
    handleRecordTaste({
      categoryId: item.categoryId,
      model: item.model,
      caseId: item.id,
      weight: 4,
    });
    setOverrides((prev) => ({
      ...prev,
      viewsDelta: {
        ...prev.viewsDelta,
        [item.id]: (prev.viewsDelta[item.id] || 0) + 1,
      },
    }));
  };

  const handleCloseCase = () => {
    setActiveCaseId(null);
    pushCleanUrl(buildRoutePath(route, selectedCategorySlug));
  };

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  };

  const handleCopyPrompt = (item: PromptCase) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(item.promptText).catch(() => {});
    }
    setCopiedId(item.id);
    setShowCopyNewsletterNudge(true);
    track('copy_prompt', { id: item.id, model: item.model, categoryId: item.categoryId });
    triggerToast(lang === 'zh' ? '提示词已复制到剪贴板' : 'Prompt copied to clipboard');
    handleRecordTaste({
      categoryId: item.categoryId,
      model: item.model,
      caseId: item.id,
      weight: 6,
    });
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

  const handleMemberAuthenticated = (session: MemberSession) => {
    setMemberUser(session.user);
    setMemberToken(session.token);
    setMagicLinkToken(null);
    const merged = Array.from(new Set([...savedIdList, ...(session.user.bookmarks || [])]));
    setSavedIdList(merged);
    if (merged.length > 0) {
      syncMemberBookmarks(merged, session.token).catch(() => {});
    }
    setRoute('account');
    pushCleanUrl('/account');
    triggerToast(lang === 'zh' ? '登录成功，欢迎回来！' : 'Signed in successfully!');
  };

  const handleMemberLogout = async () => {
    await logoutMember(memberToken);
    setMemberUser(null);
    setMemberToken(null);
    setRoute('explore');
    pushCleanUrl('/');
    triggerToast(lang === 'zh' ? '已安全退出登录' : 'Signed out');
  };

  const handleShareLink = () => {
    triggerToast(lang === 'zh' ? '作品直达链接已复制' : 'Shareable permalink copied');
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
        siteName: `${getCurrentSiteBrand().brandName} Editorial`,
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

  const handleBulkUpdateStatus = (caseIds: string[], status: CaseStatus): number => {
    if (caseIds.length === 0) return 0;
    const patch: Record<string, CaseStatus> = {};
    for (const id of caseIds) patch[id] = status;
    setOverrides((prev) => ({
      ...prev,
      statusById: { ...prev.statusById, ...patch },
    }));
    appendAudit(`Bulk updated ${caseIds.length} cases -> ${status}`);
    return caseIds.length;
  };

  const handleBulkUpdateCategory = (caseIds: string[], categoryId: number): number => {
    if (caseIds.length === 0) return 0;
    const patch: Record<string, number> = {};
    for (const id of caseIds) patch[id] = categoryId;
    setOverrides((prev) => ({
      ...prev,
      categoryById: { ...prev.categoryById, ...patch },
    }));
    appendAudit(`Bulk moved ${caseIds.length} cases -> category #${categoryId}`);
    return caseIds.length;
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
    req: Omit<TakedownRequest, 'id' | 'submittedAt' | 'status'> & {
      id?: string;
      submittedAt?: string;
      slaDeadlineAt?: string;
    },
  ) => {
    const next: TakedownRequest = {
      ...req,
      id: req.id || `TD-${Date.now().toString().slice(-6)}`,
      submittedAt: req.submittedAt || new Date().toISOString(),
      slaDeadlineAt: req.slaDeadlineAt || new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      status: 'received',
    };
    setTickets((prev) => [next, ...prev]);
  };

  const handleReportTakedown = (item: PromptCase) => {
    setActiveCaseId(null);
    setSelectedCategorySlug(null);
    setReportPrefill({
      caseId: item.id,
      sourceUrl:
        item.source.url || `${getCurrentSiteBrand().origin}/prompt/${encodeURIComponent(item.id)}`,
    });
    setRoute('about');
    pushCleanUrl(`/about?report=${encodeURIComponent(item.id)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
        onBulkUpdateStatus={handleBulkUpdateStatus}
        onBulkUpdateCategory={handleBulkUpdateCategory}
        onBatchRecategorize={handleBatchRecategorize}
        onUpdateTicketStatus={handleUpdateTicketStatus}
      />
    );
  }

  // FULL-VIEWPORT INTERACTIVE 3D ARCHITECTURAL PAVILION (/3d — dynamically code-split)
  if (route === 'pavilion') {
    return (
      <>
        <PavilionErrorBoundary lang={lang} onExit={() => handleNavigate('explore')}>
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col items-center justify-center gap-3 p-6">
                <div className="w-8 h-8 rounded-full border-2 border-[#F5C400] border-t-transparent animate-spin" />
                <p className="text-xs font-mono text-zinc-400">
                  {lang === 'zh' ? '正在加载 Three.js 3D 建筑空间展馆...' : 'Loading Three.js 3D Architectural Pavilion...'}
                </p>
              </div>
            }
          >
            <Pavilion3DView
              lang={lang}
              allCases={publishedCases}
              totalPublished={totalPublishedDisplay}
              copiedId={copiedId}
              tasteProfile={tasteProfile}
              initialLighting={theme === 'dark' ? 'darkroom' : 'daylight'}
              onExitToGallery={() => handleNavigate('explore')}
              onToggleLang={() => setLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
              onInspectCase={handleSelectCase}
              onCopyPrompt={handleCopyPrompt}
              onRecordTaste={handleRecordTaste}
            />
          </Suspense>
        </PavilionErrorBoundary>

        <CaseDetailModal
          lang={lang}
          item={activeCase}
          allCases={cases}
          navigationList={publishedCases.slice(0, 24)}
          categories={CATEGORIES}
          copiedId={copiedId}
          isSaved={activeCase ? savedIds.has(activeCase.id) : false}
          onToggleSave={handleToggleSave}
          onShareLink={handleShareLink}
          onClose={handleCloseCase}
          onCopyPrompt={handleCopyPrompt}
          onSelectCase={handleSelectCase}
          onSelectTag={handleSelectTagFromModal}
          onReportTakedown={handleReportTakedown}
        />

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-zinc-950 text-white text-xs font-medium rounded-xl shadow-lg border border-zinc-800 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Check className="w-4 h-4 text-[#F5C400]" aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  // PUBLIC GALLERY APPLICATION (Zero links or references to /admin)
  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-zinc-950 dark:text-zinc-50 transition-colors pb-18 sm:pb-0">
      <a
        href="#main-gallery"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#F5C400] focus:text-zinc-950 focus:text-xs focus:font-semibold focus:rounded-lg"
      >
        {lang === 'zh' ? '跳至主内容' : 'Skip to main content'}
      </a>

      <Header
        lang={lang}
        route={route}
        memberEmail={memberUser?.email ?? null}
        onNavigate={handleNavigate}
        onToggleLang={() => setLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
        onJumpSubscribe={() => {
          footerNewsletterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
      />

      <main
        id="main-gallery"
        className="flex-1 max-w-[1760px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-9"
      >
        {route === 'explore' && (
          <div className="space-y-8">
            {/* Flagship Widescreen Editorial Blockbuster Carousel + Rotating Themes & Hero Artwork */}
            <HeroShowcase
              lang={lang}
              totalPublished={totalPublishedDisplay}
              nb3Count={nb3CountDisplay}
              featuredCases={publishedCases.slice(0, 1400)}
              categories={CATEGORIES}
              categoryCounts={categoryCounts}
              tasteProfile={tasteProfile}
              searchQuery={filters.query}
              activeCategorySlug={filters.categorySlug}
              activeModels={filters.models}
              onSearchChange={(q) => {
                setFilters((prev) => ({ ...prev, query: q }));
                setVisibleLimit(PAGE_STEP);
              }}
              onSubmitSearch={() => {
                gallerySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              onSelectCase={handleSelectCase}
              onRecordTaste={handleRecordTaste}
              onSelectCollection={(categorySlug, query, modelFilter) => {
                setSavedOnly(false);
                setFilters((prev) => ({
                  ...prev,
                  categorySlug,
                  query: query !== undefined ? query : prev.query,
                  models:
                    modelFilter !== undefined
                      ? modelFilter
                        ? [modelFilter]
                        : []
                      : prev.models,
                }));
                setVisibleLimit(PAGE_STEP);
                gallerySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />

            {/* Search + 12 Categories + Multi-Facet Filters + Saved, Density & Studio Darkroom Controls */}
            <div ref={gallerySectionRef} className="scroll-mt-20 space-y-6">
              <FilterBar
                lang={lang}
                categories={CATEGORIES}
                categoryCounts={categoryCounts}
                filters={filters}
                totalMatching={displayTotalMatching}
                savedCount={savedIds.size}
                savedOnly={savedOnly}
                onToggleSavedOnly={() => {
                  setSavedOnly((v) => !v);
                  setVisibleLimit(PAGE_STEP);
                }}
                desktopCols={desktopCols}
                onChangeDesktopCols={setDesktopCols}
                theme={theme}
                onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                searchInputRef={searchInputRef}
                onChange={(next) => {
                  setFilters(next);
                  setVisibleLimit(PAGE_STEP);
                }}
                onReset={() => {
                  setFilters(DEFAULT_FILTERS);
                  setSavedOnly(false);
                  setVisibleLimit(PAGE_STEP);
                }}
              />

              {/* Widescreen 4/5-Column Masonry Waterfall Gallery */}
              <MasonryGallery
                lang={lang}
                cases={filteredCases}
                categories={CATEGORIES}
                visibleLimit={visibleLimit}
                totalAvailableCount={displayTotalMatching}
                copiedId={copiedId}
                desktopCols={desktopCols}
                savedIds={savedIds}
                onToggleSave={handleToggleSave}
                onSelectCase={handleSelectCase}
                onCopyPrompt={handleCopyPrompt}
                onLoadMore={() => {
                  setVisibleLimit((n) => n + PAGE_STEP);
                  if (!allShardsLoaded) {
                    ensureRemainingShardsLoaded();
                  }
                }}
                onResetFilters={() => {
                  setFilters(DEFAULT_FILTERS);
                  setSavedOnly(false);
                  setVisibleLimit(PAGE_STEP);
                }}
              />
            </div>

            {/* Editorial Invitation to the Full-Viewport Three.js 3D Architectural Pavilion */}
            <section
              aria-label={lang === 'zh' ? '3D 建筑空间展馆入口' : '3D Architectural Pavilion Entrance'}
              className="mt-10 p-6 sm:p-8 bg-zinc-950 text-zinc-50 border border-zinc-800 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-6"
            >
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-mono text-[#F5C400]">
                  {lang === 'zh'
                    ? 'Three.js 实时 PBR 展厅 · 穹顶回廊 · 双螺旋星环 · 导演剖析台'
                    : 'Interactive Three.js PBR Exhibition · Rotunda · Helix · Atelier'}
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  {lang === 'zh'
                    ? '步入 BananaGallery 3D 建筑空间展馆'
                    : 'Step Inside the 3D Architectural Pavilion'}
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  {lang === 'zh'
                    ? '在 360° 实时渲染的洞石穹顶展厅中自由环绕、切换三套影棚布光、分层拆解中心黄金动态星盘，并点击任意旗舰作品立碑直达提示词拆解灯箱。'
                    : 'Orbit freely through a honed-travertine museum rotunda, switch three studio lighting moods, explode the 10-part brushed-gold kinetic sculpture, and click any monolith to inspect its prompt.'}
                </p>
              </div>
              <div className="shrink-0">
                <a
                  href="/3d"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('pavilion');
                  }}
                  className="btn-tactile min-h-[44px] px-5 py-3 bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
                >
                  <Box className="w-4 h-4" aria-hidden="true" />
                  <span>{lang === 'zh' ? '进入 3D 空间展馆' : 'Enter 3D Pavilion'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </section>

            {/* Interactive Publication-Grade Provenance & Pipeline Architecture Diagram (Archify + Diagram Design) */}
            <ProvenanceDiagram
              lang={lang}
              totalPublished={totalPublishedDisplay}
              nb3Count={nb3CountDisplay}
            />

            {/* Editorial FAQ Section matching FAQPage Schema.org structured data */}
            <section
              aria-label={lang === 'zh' ? '常见问题与使用说明' : 'Frequently Asked Questions'}
              className="mt-8 p-6 sm:p-8 bg-[var(--surface-card)] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] rounded-2xl space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  {lang === 'zh'
                    ? `关于 ${getCurrentSiteBrand().brandName} 的常见问题`
                    : 'Frequently Asked Questions'}
                </h2>
                <span className="text-xs font-mono text-zinc-400 dark:text-zinc-500">
                  FAQ · Nano Banana Prompt Archive
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    q:
                      lang === 'zh'
                        ? `${getCurrentSiteBrand().brandName} 是什么网站？提供哪些 Nano Banana 提示词？`
                        : `What is ${getCurrentSiteBrand().brandName} and which models are covered?`,
                    a:
                      lang === 'zh'
                        ? `${getCurrentSiteBrand().brandName} 是面向全球创作者的免费中英双语 AI 视觉提示词灵感库，目前已去重收录 ${totalPublishedDisplay.toLocaleString()} 条 Nano Banana 3、Nano Banana Pro 与 Nano Banana 2.1 高清实测图例与原始 Prompt（含 ${nb3CountDisplay.toLocaleString()} 条 Nano Banana 3 样本），覆盖 12 大创作分类。`
                        : `${getCurrentSiteBrand().brandName} is a free bilingual (Chinese & English) AI prompt gallery indexing ${totalPublishedDisplay.toLocaleString()} curated Nano Banana 3, Pro, and 2.1 text-to-image examples across 12 creative categories.`,
                  },
                  {
                    q:
                      lang === 'zh'
                        ? '如何高效检索、拆解并复用这里的提示词？'
                        : 'How can I search, dissect, and reuse prompts?',
                    a:
                      lang === 'zh'
                        ? '支持首页精选大片主题轮播预览、中英文全文搜索（按 / 快捷聚焦）、按模型代际/画幅比例/分辨率筛选、浅色画廊/暗房深色切换与本地收藏夹。点击任意作品卡片即可打开高清灯箱，查看结构拆解并一键复制 Prompt 或分享链接。'
                        : 'Preview curated themes in the rotating hero showcase, use bilingual full-text search (press / to focus), filter by model generation, aspect ratio, or resolution, switch between Gallery Daylight and Studio Darkroom, and inspect Prompt Anatomy with one-click copy.',
                  },
                  {
                    q:
                      lang === 'zh'
                        ? '图库内容多久更新一次？如何保障数据质量与版权合规？'
                        : 'How often is the library synced and how is provenance handled?',
                    a:
                      lang === 'zh'
                        ? '开源自动化流水线每 4 小时同步 29 大开源提示词仓库，经过 pHash 与 64-bit SimHash 双层去重及双语安全过滤后入库；每条作品均保留原始作者署名、出处链接与 C2PA 内容凭证标识，并提供 24 小时版权下架通道。'
                        : 'Our open-source pipeline syncs 29 open-source repositories every 4 hours with pHash + 64-bit SimHash deduplication, bilingual SFW screening, author attribution, C2PA markers, and a 24-hour takedown channel.',
                  },
                ].map((faq) => (
                  <details
                    key={faq.q}
                    open
                    className="p-4 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 rounded-xl group"
                  >
                    <summary className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-100 cursor-pointer list-none flex items-start justify-between gap-2">
                      <span>{faq.q}</span>
                    </summary>
                    <p className="mt-2.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {faq.a}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        )}

        {route === 'videos' && (
          <Suspense
            fallback={
              <div className="py-20 text-center text-sm text-zinc-500">
                {lang === 'zh' ? '正在加载视频画廊...' : 'Loading the video gallery...'}
              </div>
            }
          >
            <VideoGalleryView lang={lang} />
          </Suspense>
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
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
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

        {route === 'pricing' && (
          <PricingView
            lang={lang}
            totalPublished={totalPublishedDisplay}
            memberUser={memberUser}
            memberToken={memberToken}
            onNavigateLogin={() => handleNavigate('login')}
            onNavigateAccount={() => handleNavigate('account')}
          />
        )}

        {route === 'login' && (
          <LoginView
            lang={lang}
            initialToken={magicLinkToken}
            onAuthenticated={handleMemberAuthenticated}
            onNavigatePricing={() => handleNavigate('pricing')}
          />
        )}

        {route === 'account' &&
          (memberUser ? (
            <AccountView
              lang={lang}
              memberUser={memberUser}
              memberToken={memberToken}
              savedIds={savedIds}
              allCases={cases}
              onSelectCase={handleSelectCase}
              onSyncBookmarksComplete={(merged) => setSavedIdList(merged)}
              onNavigatePricing={() => handleNavigate('pricing')}
              onLogout={handleMemberLogout}
            />
          ) : (
            <LoginView
              lang={lang}
              initialToken={magicLinkToken}
              onAuthenticated={handleMemberAuthenticated}
              onNavigatePricing={() => handleNavigate('pricing')}
            />
          ))}

        {route === 'about' && (
          <AboutComplianceView
            lang={lang}
            tickets={tickets}
            prefillCaseId={reportPrefill?.caseId ?? null}
            prefillSourceUrl={reportPrefill?.sourceUrl ?? null}
            onSubmitTakedown={handleSubmitTakedown}
          />
        )}

        {(route === 'terms' || route === 'privacy' || route === 'aup') && (
          <LegalDocumentView lang={lang} doc={route} />
        )}
      </main>

      {/* Semantic Editorial Footer with Newsletter Subscription, 12-Category Internal Links & Feeds (Public Only) */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 mt-16">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div
              id="newsletter-subscribe"
              ref={footerNewsletterRef}
              className="lg:col-span-6 space-y-4 scroll-mt-24"
            >
              <div className="space-y-1.5">
                <p className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50">
                  {getCurrentSiteBrand().brandName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-lg">
                  {lang === 'zh'
                    ? `面向设计师、摄影师与 AI 创作者的 ${totalPublishedDisplay.toLocaleString()} 条 Nano Banana 3 / Pro / 2.1 中英双语提示词视觉档案库。`
                    : `Curated bilingual archive of ${totalPublishedDisplay.toLocaleString()} Nano Banana 3, Pro & 2.1 text-to-image prompts for designers, photographers, and AI creators.`}
                </p>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {lang === 'zh'
                      ? '按主题订阅专业提示词灵感（每日 / 每周直达邮箱）'
                      : 'Subscribe by Topic — Daily or Weekly Pro Prompt Digests'}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {lang === 'zh'
                      ? '勾选您关注的创作主题与频率，定期为您精选高分 Nano Banana 3 提示词与实测图例，随时一键调整或退订。'
                      : 'Pick your favorite categories and cadence. Get hand-picked Nano Banana 3 prompts delivered automatically.'}
                  </p>
                </div>
                <NewsletterForm
                  lang={lang}
                  source="footer"
                  initialTopic={selectedCategorySlug || filters.categorySlug || undefined}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                <a
                  href="/rss.xml"
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
                >
                  RSS Feed
                </a>
                <a
                  href="/sitemap.xml"
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
                >
                  Sitemap
                </a>
                <a
                  href="/llms.txt"
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
                >
                  llms.txt
                </a>
                <a
                  href="/videos"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('videos');
                  }}
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {lang === 'zh' ? '视频画廊' : 'Videos'}
                </a>
                <a
                  href="/pricing"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('pricing');
                  }}
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {lang === 'zh' ? 'Pro 定价' : 'Pricing'}
                </a>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('about');
                  }}
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {t.nav.about}
                </a>
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('terms');
                  }}
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {lang === 'zh' ? '服务条款' : 'Terms'}
                </a>
                <a
                  href="mailto:support@bananagallery.art"
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
                >
                  support@bananagallery.art
                </a>
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('privacy');
                  }}
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {lang === 'zh' ? '隐私政策' : 'Privacy'}
                </a>
                <a
                  href="/aup"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavigate('aup');
                  }}
                  className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {lang === 'zh' ? '可接受使用政策' : 'Acceptable Use'}
                </a>
                <PWAInstallButton lang={lang} variant="footer" />
              </div>
            </div>

            <nav
              aria-label={lang === 'zh' ? '12 大分类导航' : '12 Prompt Categories'}
              className="lg:col-span-6"
            >
              <p className="text-[11px] font-mono tracking-wider text-zinc-400 dark:text-zinc-500 mb-3">
                {lang === 'zh' ? '12 大提示词专题目录' : '12 Curated Prompt Categories'}
              </p>
              <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                {CATEGORIES.map((cat) => (
                  <li key={cat.slug}>
                    <a
                      href={`/category/${cat.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        setRoute('categories');
                        handleSelectCategorySlug(cat.slug);
                      }}
                      className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors inline-flex items-center gap-1.5"
                    >
                      <span>{lang === 'zh' ? cat.nameZh : cat.nameEn}</span>
                      <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                        {(categoryCounts.get(cat.id) ?? 0).toLocaleString()}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="pt-5 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3 text-xs text-zinc-400 dark:text-zinc-500">
            <p className="leading-relaxed max-w-4xl">
              BananaGallery (bananagallery.art) is an independent AI prompt curation and showcase platform. It is not affiliated with, endorsed by, or sponsored by Google, Nano Banana, or any underlying AI model provider.
            </p>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <p>{t.footer.disclaimer}</p>
            <div className="flex items-center gap-4">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  setLang('zh');
                }}
                className="hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                中文版
              </a>
              <a
                href="/?lang=en"
                onClick={(e) => {
                  e.preventDefault();
                  setLang('en');
                }}
                className="hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                English
              </a>
              <span>© {new Date().getFullYear()} {getCurrentSiteBrand().brandName}</span>
            </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Case Detail Lightbox Modal with Prev/Next Navigation, Share Bar, Newsletter & Bookmarking */}
      <CaseDetailModal
        lang={lang}
        item={activeCase}
        allCases={cases}
        navigationList={filteredCases}
        categories={CATEGORIES}
        copiedId={copiedId}
        isSaved={activeCase ? savedIds.has(activeCase.id) : false}
        onToggleSave={handleToggleSave}
        onShareLink={handleShareLink}
        onClose={handleCloseCase}
        onCopyPrompt={handleCopyPrompt}
        onSelectCase={handleSelectCase}
        onSelectTag={handleSelectTagFromModal}
        onReportTakedown={handleReportTakedown}
      />

      {/* Floating Back-to-Top Action (44x44px touch target, clear of mobile bottom nav) */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label={lang === 'zh' ? '返回顶部' : 'Back to top'}
          title={lang === 'zh' ? '返回顶部' : 'Back to top'}
          className="fixed bottom-20 sm:bottom-6 right-4 sm:right-5 z-40 w-11 h-11 rounded-xl bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 border border-zinc-800 dark:border-[#E5B800] shadow-lg inline-flex items-center justify-center hover:scale-105 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]"
        >
          <ArrowUp className="w-5 h-5" aria-hidden="true" />
        </button>
      )}

      {/* PWA Mobile Install Banner & Offline Status Indicator */}
      <MobileInstallBanner lang={lang} hidden={Boolean(activeCase)} />
      <OfflineIndicator
        lang={lang}
        savedCount={savedIds.size}
        onOpenSaved={() => {
          setRoute('explore');
          setSavedOnly(true);
          setVisibleLimit(PAGE_STEP);
          gallerySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {/* Native-Style Mobile Bottom Navigation (sm:hidden, safe-area inset aware) */}
      <MobileBottomNav
        lang={lang}
        route={route}
        savedOnly={savedOnly}
        savedCount={savedIds.size}
        memberEmail={memberUser?.email ?? null}
        onNavigate={(target) => {
          if (target === 'explore') {
            setSavedOnly(false);
          }
          handleNavigate(target);
        }}
        onOpenSaved={() => {
          if (route !== 'explore') {
            handleNavigate('explore');
          }
          setSavedOnly(true);
          setVisibleLimit(PAGE_STEP);
          window.requestAnimationFrame(() => {
            gallerySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }}
      />

      {/* Crisp Floating Action Confirmation Toast + Subtle Post-Copy Digest Jump */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-medium rounded-xl shadow-lg border border-zinc-800 dark:border-zinc-200 inline-flex items-center gap-2.5 whitespace-nowrap"
        >
          <Check className="w-4 h-4 text-[#F5C400] dark:text-emerald-600" aria-hidden="true" />
          <span>{toastMessage}</span>
          {showCopyNewsletterNudge && (
            <button
              type="button"
              onClick={() => {
                setToastMessage(null);
                setShowCopyNewsletterNudge(false);
                footerNewsletterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="pl-2 border-l border-zinc-700 dark:border-zinc-300 text-[#F5C400] dark:text-zinc-900 font-semibold underline underline-offset-2 cursor-pointer"
            >
              {lang === 'zh' ? '订阅同主题每日/每周灵感？' : 'Daily/Weekly topic prompts?'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
