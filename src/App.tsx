import { useEffect, useMemo, useState } from 'react';
import type {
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
import { checkDuplicate, evaluateQualityGate } from './lib/dedup';
import { Header, type AppRoute } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { MasonryGallery } from './components/MasonryGallery';
import { CaseDetailModal } from './components/CaseDetailModal';
import { CategoryDirectoryView } from './components/CategoryDirectoryView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AboutComplianceView } from './components/AboutComplianceView';

const STORAGE_KEYS = {
  cases: 'nanobanana_cases_v1',
  runs: 'nanobanana_runs_v1',
  tickets: 'nanobanana_takedowns_v1',
  lang: 'nanobanana_lang_v1',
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

  const [cases, setCases] = useState<PromptCase[]>(() =>
    loadJson<PromptCase[]>(STORAGE_KEYS.cases, SEED_CASES),
  );
  const [syncRuns, setSyncRuns] = useState<SyncRun[]>(() =>
    loadJson<SyncRun[]>(STORAGE_KEYS.runs, INITIAL_SYNC_RUNS),
  );
  const [tickets, setTickets] = useState<TakedownRequest[]>(() =>
    loadJson<TakedownRequest[]>(STORAGE_KEYS.tickets, []),
  );

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [visibleLimit, setVisibleLimit] = useState(16);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  // Sync URL hash with route for bookmarkable navigation
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash.startsWith('/admin')) {
        setRoute('admin');
      } else if (hash.startsWith('/about')) {
        setRoute('about');
      } else if (hash.startsWith('/category/')) {
        const slug = hash.replace('/category/', '').split('?')[0];
        setRoute('categories');
        setSelectedCategorySlug(slug || null);
      } else if (hash.startsWith('/categories')) {
        setRoute('categories');
        setSelectedCategorySlug(null);
      } else {
        setRoute('explore');
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.cases, JSON.stringify(cases));
    } catch {
      // Ignore storage quota issues
    }
  }, [cases]);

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

  const publishedCases = useMemo(
    () => cases.filter((c) => c.status === 'published'),
    [cases],
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of publishedCases) {
      map.set(item.categoryId, (map.get(item.categoryId) || 0) + 1);
    }
    return map;
  }, [publishedCases]);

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

  const handleNavigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (nextRoute !== 'categories') {
      setSelectedCategorySlug(null);
    }
    const targetHash = nextRoute === 'explore' ? '#/' : `#/${nextRoute}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategorySlug = (slug: string | null) => {
    setSelectedCategorySlug(slug);
    setVisibleLimit(16);
    window.location.hash = slug ? `#/category/${slug}` : '#/categories';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCase = (item: PromptCase) => {
    setActiveCaseId(item.id);
    setCases((prev) =>
      prev.map((c) => (c.id === item.id ? { ...c, views: c.views + 1 } : c)),
    );
  };

  const handleCopyPrompt = (item: PromptCase) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(item.promptText).catch(() => {});
    }
    setCopiedId(item.id);
    setCases((prev) =>
      prev.map((c) => (c.id === item.id ? { ...c, copies: c.copies + 1 } : c)),
    );
    window.setTimeout(() => {
      setCopiedId((current) => (current === item.id ? null : current));
    }, 1800);
  };

  const handleSelectTagFromModal = (tag: string) => {
    setRoute('explore');
    setSelectedCategorySlug(null);
    setFilters((prev) => ({
      ...prev,
      styleTags: prev.styleTags.includes(tag) ? prev.styleTags : [...prev.styleTags, tag],
    }));
  };

  const handleRunIncrementalSync = () => {
    const now = new Date();
    const addedCases: PromptCase[] = [];
    let added = 0;
    let variants = 0;
    let duplicates = 0;
    let filtered = 0;
    const errors: string[] = [];

    const workingPool = [...cases];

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
          source: 'GitHub + youwind + localbanana (live batch)',
          type: 'prompt_site',
          fetched: INCREMENTAL_SYNC_CANDIDATES.length,
          accepted: added + variants,
          duplicates,
          failed: filtered,
        },
      ],
      errorTop: errors,
    };

    if (addedCases.length > 0) {
      setCases((prev) => [...addedCases, ...prev]);
    }
    setSyncRuns((prev) => [newRun, ...prev]);

    return { added, variants, duplicates, filtered };
  };

  const handleApproveCase = (caseId: string) => {
    setCases((prev) =>
      prev.map((c) =>
        c.id === caseId
          ? { ...c, status: 'published', publishedAt: new Date().toISOString() }
          : c,
      ),
    );
  };

  const handleRejectCase = (caseId: string) => {
    setCases((prev) =>
      prev.map((c) => (c.id === caseId ? { ...c, status: 'archived' } : c)),
    );
  };

  const handleUpdateCategory = (caseId: string, categoryId: number) => {
    setCases((prev) =>
      prev.map((c) => (c.id === caseId ? { ...c, categoryId } : c)),
    );
  };

  const handleBatchRecategorize = (tag: string, targetCategoryId: number): number => {
    const normalized = tag.toLowerCase();
    let updated = 0;
    setCases((prev) =>
      prev.map((c) => {
        if (c.styleTags.some((t) => t.toLowerCase() === normalized)) {
          updated += 1;
          return { ...c, categoryId: targetCategoryId };
        }
        return c;
      }),
    );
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
                    10,000+{' '}
                    <span className="text-xs font-normal text-zinc-500">
                      ({publishedCases.length} live)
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
                setVisibleLimit(16);
              }}
              onReset={() => {
                setFilters(DEFAULT_FILTERS);
                setVisibleLimit(16);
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
              onLoadMore={() => setVisibleLimit((n) => n + 12)}
              onResetFilters={() => {
                setFilters(DEFAULT_FILTERS);
                setVisibleLimit(16);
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
              setVisibleLimit(16);
            }}
            onResetFilters={() => {
              setFilters({ ...DEFAULT_FILTERS, categorySlug: selectedCategorySlug });
              setVisibleLimit(16);
            }}
            onSelectCase={handleSelectCase}
            onCopyPrompt={handleCopyPrompt}
            onLoadMore={() => setVisibleLimit((n) => n + 12)}
          />
        )}

        {route === 'admin' && (
          <AdminDashboardView
            lang={lang}
            cases={cases}
            categories={CATEGORIES}
            syncRuns={syncRuns}
            onRunIncrementalSync={handleRunIncrementalSync}
            onApproveCase={handleApproveCase}
            onRejectCase={handleRejectCase}
            onUpdateCategory={handleUpdateCategory}
            onBatchRecategorize={handleBatchRecategorize}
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

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-zinc-200 bg-white mt-16">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-zinc-500">
          <p>{t.footer.disclaimer}</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('about')}
              className="hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
            >
              {t.nav.about}
            </button>
            <span>{t.footer.rights}</span>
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
