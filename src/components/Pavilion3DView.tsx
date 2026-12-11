import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Check,
  Eye,
  LayoutGrid,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type { Language, PromptCase } from '../types/case';
import { CaseArtwork } from './CaseArtwork';
import {
  PAVILION_LIGHTING_CONFIGS,
  PAVILION_SCENE_MODES,
  type CameraPresetId,
  type PavilionLightingPreset,
  type PavilionSceneMode,
} from '../lib/pavilionMath';
import { CURATED_HERO_THEMES } from '../lib/heroThemes';
import {
  PAVILION_ROTATION_SECONDS,
  formatCountdownMMSS,
  selectPavilionWaveCases,
  type PavilionThemeFilterId,
  type TasteSignal,
  type VisitorTasteProfile,
} from '../lib/personalization';
import { getCurrentSiteBrand } from '../lib/siteBrand';
import { PavilionEngine } from '../three/PavilionEngine';

interface Pavilion3DViewProps {
  lang: Language;
  allCases: PromptCase[];
  totalPublished?: number;
  copiedId: string | null;
  tasteProfile: VisitorTasteProfile;
  initialLighting?: PavilionLightingPreset;
  onExitToGallery: () => void;
  onToggleLang: () => void;
  onInspectCase: (item: PromptCase) => void;
  onCopyPrompt: (item: PromptCase) => void;
  onRecordTaste: (signal: TasteSignal) => void;
}

const PAVILION_THEME_SHORT_LABELS: Record<string, { zh: string; en: string }> = {
  'nb3-flagship': { zh: 'NB3 旗舰', en: 'NB3 Flagship' },
  'product-ecommerce': { zh: '商业静物', en: 'Product' },
  'posters-layout': { zh: '瑞士海报', en: 'Posters' },
  '3d-rendering': { zh: '建筑 3D', en: '3D Arch' },
  'portraits-selfies': { zh: '电影人像', en: 'Portraits' },
  'scifi-fantasy': { zh: '科幻奇幻', en: 'Sci-Fi' },
};

export function Pavilion3DView({
  lang,
  allCases,
  totalPublished = 50224,
  copiedId,
  tasteProfile,
  initialLighting = 'daylight',
  onExitToGallery,
  onToggleLang,
  onInspectCase,
  onCopyPrompt,
  onRecordTaste,
}: Pavilion3DViewProps) {
  const isZh = lang === 'zh';

  const [activeThemeId, setActiveThemeId] = useState<PavilionThemeFilterId>('all');
  const [waveIndex, setWaveIndex] = useState<number>(0);
  const [rotationPaused, setRotationPaused] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(PAVILION_ROTATION_SECONDS);

  // Dynamically curated 6 artworks for the current theme filter & 2-minute exhibition wave
  const artworks = useMemo(
    () => selectPavilionWaveCases(allCases, activeThemeId, tasteProfile, waveIndex, 6),
    [allCases, activeThemeId, tasteProfile, waveIndex],
  );

  const artworksKey = useMemo(() => artworks.map((a) => a.id).join('|'), [artworks]);

  // Freeze initial 6 artworks strictly for initial WebGL construction; updates happen in-place
  const initialArtworksRef = useRef<PromptCase[] | null>(null);
  const lastSyncedKeyRef = useRef<string>('');
  if (!initialArtworksRef.current) {
    initialArtworksRef.current = artworks;
    lastSyncedKeyRef.current = artworksKey;
  }

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PavilionEngine | null>(null);

  const [sceneMode, setSceneMode] = useState<PavilionSceneMode>('rotunda');
  const [lighting, setLighting] = useState<PavilionLightingPreset>(initialLighting);
  const [explodeRatio, setExplodeRatio] = useState<number>(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [staticMode, setStaticMode] = useState<boolean>(false);
  const [prefersReducedMotion] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
  const [tabHidden, setTabHidden] = useState<boolean>(false);

  const effectiveStaticMode = staticMode || webglError;

  const callbacksRef = useRef({
    setSelectedIndex,
    setHoveredIndex,
    setWebglError,
  });
  callbacksRef.current = {
    setSelectedIndex,
    setHoveredIndex,
    setWebglError,
  };

  // Track page visibility so the 2-minute rotation timer pauses cleanly in background tabs
  useEffect(() => {
    const onVisibilityChange = () => {
      setTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Mount Three.js WebGLRenderer only when 3D mode is active; dispose cleanly when switching to Static Mode
  useEffect(() => {
    if (effectiveStaticMode) {
      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }
      return;
    }

    const mount = canvasMountRef.current;
    const seedArtworks = artworks.length > 0 ? artworks : initialArtworksRef.current;
    if (!mount || !seedArtworks) return;

    lastSyncedKeyRef.current = seedArtworks.map((a) => a.id).join('|');

    let engine: PavilionEngine | null = null;
    try {
      engine = new PavilionEngine(
        mount,
        seedArtworks,
        {
          mode: sceneMode,
          lighting,
          explodeRatio,
        },
        {
          onSelectArtwork: (idx) => callbacksRef.current.setSelectedIndex(idx),
          onHoverArtwork: (idx) => callbacksRef.current.setHoveredIndex(idx),
          onContextLost: (lost) => callbacksRef.current.setWebglError(lost),
        },
      );
      engineRef.current = engine;
    } catch {
      setWebglError(true);
    }

    return () => {
      engineRef.current = null;
      if (engine) engine.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveStaticMode]);

  // Push live artwork swaps into the 6 monoliths in-place whenever theme or 2-minute wave changes
  useEffect(() => {
    if (effectiveStaticMode || !engineRef.current || artworksKey === lastSyncedKeyRef.current) return;
    lastSyncedKeyRef.current = artworksKey;
    engineRef.current.updateArtworks(artworks);
  }, [artworks, artworksKey, effectiveStaticMode]);

  // Continuous 2-minute (120s) automatic exhibition artwork rotation timer (paused when hidden or user-paused)
  useEffect(() => {
    if (rotationPaused || tabHidden) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setWaveIndex((w) => w + 1);
          return PAVILION_ROTATION_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rotationPaused, tabHidden]);

  const handleSelectTheme = (nextThemeId: PavilionThemeFilterId) => {
    if (nextThemeId === activeThemeId) return;
    setActiveThemeId(nextThemeId);
    setWaveIndex(0);
    setSecondsLeft(PAVILION_ROTATION_SECONDS);
    if (nextThemeId !== 'all') {
      const themeMeta = CURATED_HERO_THEMES.find((t) => t.id === nextThemeId);
      if (themeMeta) {
        onRecordTaste({
          themeId: themeMeta.id,
          categoryId: themeMeta.categoryId,
          model: themeMeta.modelFilter,
          weight: 4,
        });
      }
    }
  };

  const handleRotateNow = () => {
    setWaveIndex((w) => w + 1);
    setSecondsLeft(PAVILION_ROTATION_SECONDS);
  };

  const handleSelectMode = (nextMode: PavilionSceneMode) => {
    setSceneMode(nextMode);
    engineRef.current?.setSceneMode(nextMode);
  };

  const handleSelectLighting = (nextLighting: PavilionLightingPreset) => {
    setLighting(nextLighting);
    engineRef.current?.setLightingPreset(nextLighting);
  };

  const handleExplodeChange = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setExplodeRatio(clamped);
    engineRef.current?.setExplodeRatio(clamped);
  };

  const handleCameraPreset = (preset: CameraPresetId) => {
    engineRef.current?.setCameraPreset(preset);
  };

  const handleStepArtwork = (delta: number) => {
    const total = artworks.length;
    if (total === 0) return;
    const nextIdx =
      selectedIndex === null
        ? delta > 0
          ? 0
          : total - 1
        : (selectedIndex + delta + total) % total;
    engineRef.current?.focusArtwork(nextIdx);
  };

  // Keyboard shortcuts: 1/2/3 scenes, Left/Right artwork cycle, R overview, H hide/show HUD, Esc clear focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === '1') {
        handleSelectMode('rotunda');
      } else if (e.key === '2') {
        handleSelectMode('helix');
      } else if (e.key === '3') {
        handleSelectMode('atelier');
      } else if (e.key === 'h' || e.key === 'H') {
        setHudCollapsed((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        handleCameraPreset('overview');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepArtwork(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepArtwork(-1);
      } else if (e.key === 'Escape' && selectedIndex !== null) {
        engineRef.current?.clearSelection();
        engineRef.current?.setCameraPreset('overview');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIndex, artworks.length]);

  const lightingCfg = PAVILION_LIGHTING_CONFIGS[lighting];
  const isDarkSurface = lightingCfg.uiSurfaceMode === 'dark';

  const focusedCase =
    selectedIndex !== null && artworks[selectedIndex] ? artworks[selectedIndex] : null;
  const hoveredCase =
    hoveredIndex !== null && artworks[hoveredIndex] ? artworks[hoveredIndex] : null;

  const activeSceneMeta = useMemo(
    () => PAVILION_SCENE_MODES.find((m) => m.id === sceneMode) || PAVILION_SCENE_MODES[0],
    [sceneMode],
  );

  const activeThemeLabel = useMemo(() => {
    if (activeThemeId === 'all') {
      return isZh ? '全馆精选' : 'All Themes';
    }
    const short = PAVILION_THEME_SHORT_LABELS[activeThemeId];
    if (short) return isZh ? short.zh : short.en;
    const found = CURATED_HERO_THEMES.find((t) => t.id === activeThemeId);
    return found ? (isZh ? found.titleZh : found.titleEn) : isZh ? '全馆精选' : 'All Themes';
  }, [activeThemeId, isZh]);

  const countdownText = formatCountdownMMSS(secondsLeft);

  // Clean opaque/rgba HUD surfaces — strictly ZERO backdrop-filter over active WebGL canvas
  const surfaceClass = isDarkSurface
    ? 'bg-[#101116]/94 text-zinc-100 border-white/12'
    : 'bg-[#FAF9F6]/94 text-zinc-950 border-zinc-900/12';

  const subtleTextClass = isDarkSurface ? 'text-zinc-400' : 'text-zinc-600';
  const dividerClass = isDarkSurface ? 'bg-white/12' : 'bg-zinc-900/12';
  const borderSubtleClass = isDarkSurface ? 'border-white/10' : 'border-zinc-900/10';
  const inactiveBtnClass = isDarkSurface
    ? 'text-zinc-300 hover:text-white hover:bg-white/8'
    : 'text-zinc-700 hover:text-zinc-950 hover:bg-zinc-900/6';
  const activeBtnClass = 'bg-[#F5C400] text-zinc-950 font-semibold';

  return (
    <div
      data-testid="pavilion-3d-root"
      data-scene-mode={sceneMode}
      data-lighting={lighting}
      data-theme-filter={activeThemeId}
      data-wave={String(waveIndex)}
      data-seconds-left={String(secondsLeft)}
      data-rotation-paused={rotationPaused ? 'true' : 'false'}
      data-selected-artwork={selectedIndex === null ? 'none' : String(selectedIndex)}
      data-explode={String(Math.round(explodeRatio * 100))}
      data-hud-collapsed={hudCollapsed ? 'true' : 'false'}
      data-static-mode={effectiveStaticMode ? 'true' : 'false'}
      className="relative w-screen h-[100dvh] overflow-hidden select-none"
      style={{
        backgroundColor: `#${lightingCfg.backgroundHex.toString(16).padStart(6, '0')}`,
      }}
    >
      {/* Dedicated Empty WebGL Mount Container (never re-rendered by HUD state) */}
      {!effectiveStaticMode && (
        <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />
      )}

      {/* Accessible Static Exhibition Fallback Mode (auto-enabled on WebGL failure or toggled by user) */}
      {effectiveStaticMode && (
        <div
          data-testid="pavilion-static-gallery"
          className={`absolute inset-0 z-10 overflow-y-auto pt-24 pb-44 px-4 sm:px-8 ${
            isDarkSurface ? 'bg-[#0C0D12] text-zinc-100' : 'bg-[#F8F7F4] text-zinc-950'
          }`}
        >
          <div className="max-w-6xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className={`text-xs font-mono ${subtleTextClass}`}>
                  {webglError
                    ? isZh
                      ? `WebGL 不可用 · 已自动切换至轻量静态展陈模式（全库 ${totalPublished.toLocaleString()} 条提示词）`
                      : `WebGL unavailable · Showing lightweight static exhibition (${totalPublished.toLocaleString()} prompts indexed)`
                    : isZh
                      ? `轻量静态展陈模式 · ${activeThemeLabel} · 第 ${waveIndex + 1} 轮（每 2 分钟自动轮换）`
                      : `Static Exhibition Mode · ${activeThemeLabel} · Wave ${waveIndex + 1} (auto-rotates every 2 min)`}
                </p>
                {prefersReducedMotion && (
                  <p className={`text-[11px] mt-1 ${subtleTextClass}`}>
                    {isZh
                      ? '已检测到系统开启“减少动态效果”，静态模式可大幅降低设备功耗。'
                      : 'Reduced motion preference detected; static mode minimizes GPU and battery usage.'}
                  </p>
                )}
              </div>
              {!webglError && (
                <button
                  type="button"
                  onClick={() => setStaticMode(false)}
                  className="btn-tactile min-h-[36px] px-3 text-xs font-semibold rounded-lg bg-[#F5C400] text-zinc-950 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Box className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isZh ? '返回实时 3D 模式' : 'Return to Live 3D'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {artworks.map((item, idx) => (
                <article
                  key={item.id}
                  className={`rounded-2xl border overflow-hidden flex flex-col ${
                    isDarkSurface
                      ? 'bg-[#14151C] border-white/10'
                      : 'bg-white border-zinc-200 shadow-xs'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onInspectCase(item)}
                    className="block w-full aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-900 cursor-pointer"
                  >
                    <CaseArtwork
                      item={item}
                      alt={isZh ? item.titleZh : item.titleEn}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <p className={`text-[11px] font-mono tabular-nums ${subtleTextClass}`}>
                        0{idx + 1} · {item.model} · {item.resolution}
                      </p>
                      <h2 className="font-display text-sm font-bold line-clamp-1">
                        {isZh ? item.titleZh : item.titleEn}
                      </h2>
                      <p className={`text-xs line-clamp-2 ${subtleTextClass}`}>{item.promptText}</p>
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-zinc-200/60 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => onInspectCase(item)}
                        className="btn-tactile flex-1 min-h-[36px] px-3 text-xs font-semibold rounded-lg bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isZh ? '查看提示词' : 'Inspect Prompt'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyPrompt(item)}
                        className={`btn-tactile min-h-[36px] px-3 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 cursor-pointer ${
                          isDarkSurface
                            ? 'border-white/15 hover:bg-white/10 text-zinc-100'
                            : 'border-zinc-900/15 hover:bg-zinc-900/6 text-zinc-900'
                        }`}
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedId === item.id ? (isZh ? '已复制' : 'Copied') : isZh ? '复制' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Navigation & Exhibition Status Badge (Zero Side-Panel Clutter) */}
      <div className="pointer-events-none fixed top-4 left-4 right-4 z-20 flex items-center justify-between gap-3">
        <div
          className={`pointer-events-auto inline-flex items-center gap-3 px-3.5 py-2 rounded-xl border shadow-sm ${surfaceClass}`}
        >
          <button
            type="button"
            onClick={onExitToGallery}
            aria-label={
              isZh
                ? `返回 ${getCurrentSiteBrand().brandName} 画廊首页`
                : `Back to ${getCurrentSiteBrand().brandName} Gallery`
            }
            className={`btn-tactile min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium rounded-lg px-2 py-1 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${inactiveBtnClass}`}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{getCurrentSiteBrand().brandName}</span>
          </button>

          <span className={`w-px h-4 ${dividerClass}`} aria-hidden="true" />

          <div className="min-w-0">
            <h1 className="font-display text-xs sm:text-sm font-bold leading-tight truncate">
              {isZh ? '第一展馆 · 3D 建筑空间' : 'Pavilion I · 3D Architecture'}
            </h1>
            <p className={`hidden sm:block text-[11px] leading-tight truncate font-mono tabular-nums ${subtleTextClass}`}>
              {effectiveStaticMode
                ? isZh
                  ? '静态策展模式'
                  : 'Static Mode'
                : isZh
                  ? activeSceneMeta.labelZh
                  : activeSceneMeta.labelEn}
              {' · '}
              {activeThemeLabel}
              {' · '}
              {hoveredCase
                ? isZh
                  ? hoveredCase.titleZh
                  : hoveredCase.titleEn
                : isZh
                  ? `第 ${waveIndex + 1} 轮 · ${rotationPaused ? '已暂停轮换' : `${countdownText} 后轮换展品`}`
                  : `Wave ${waveIndex + 1} · ${rotationPaused ? 'Rotation paused' : `Rotates in ${countdownText}`}`}
            </p>
          </div>
        </div>

        {/* Top-Right Compact Mode & Language Controls */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {!webglError && (
            <button
              type="button"
              data-testid="pavilion-toggle-static"
              aria-pressed={effectiveStaticMode}
              onClick={() => setStaticMode((v) => !v)}
              className={`btn-tactile min-h-[40px] px-3 text-xs font-medium rounded-xl border shadow-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${surfaceClass}`}
            >
              {effectiveStaticMode ? (
                <>
                  <Box className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isZh ? '3D 模式' : '3D Mode'}</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isZh ? '静态模式' : 'Static Mode'}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={isZh ? 'Switch interface to English' : '切换界面为中文'}
            className={`btn-tactile min-h-[40px] px-3.5 text-xs font-semibold rounded-xl border shadow-sm whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${surfaceClass}`}
          >
            {isZh ? 'EN' : '中文'}
          </button>
        </div>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Center Occlusion) */}
      <div
        className="fixed left-1/2 bottom-4 z-20 w-[min(1080px,95vw)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{
          transform: hudCollapsed
            ? 'translate(-50%, calc(100% - 34px))'
            : 'translate(-50%, 0)',
        }}
      >
        {/* Collapse / Expand Cinema-Zen Toggle Tab attached cleanly to Dock Top */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setHudCollapsed((v) => !v)}
            aria-expanded={!hudCollapsed}
            aria-label={
              hudCollapsed
                ? isZh
                  ? '展开控制栏'
                  : 'Show Controls'
                : isZh
                  ? '收起控制栏进入纯净观赏模式'
                  : 'Hide Controls for Zen View'
            }
            className={`btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-medium rounded-lg border shadow-sm whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${surfaceClass}`}
          >
            {hudCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isZh ? '展开控制栏 (H)' : 'Show Controls (H)'}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isZh ? '收起控制栏 (H)' : 'Hide Controls (H)'}</span>
              </>
            )}
          </button>
        </div>

        {/* Main Dock Body */}
        <div
          className={`rounded-2xl border shadow-lg px-3.5 py-2.5 sm:px-4 sm:py-3 space-y-2 ${surfaceClass}`}
        >
          {/* Focused Artwork Curator Action Strip (appears inline inside dock when an artwork is focused) */}
          {focusedCase && (
            <div
              data-testid="pavilion-focused-bar"
              className={`pb-2 border-b flex flex-wrap items-center justify-between gap-2.5 ${borderSubtleClass}`}
            >
              <div className="min-w-0 flex-1">
                <p className={`text-[11px] font-mono tabular-nums ${subtleTextClass}`}>
                  0{(selectedIndex ?? 0) + 1} / 0{artworks.length} · {focusedCase.model} ·{' '}
                  {focusedCase.resolution}
                </p>
                <p className="font-display text-xs sm:text-sm font-bold truncate">
                  {isZh ? focusedCase.titleZh : focusedCase.titleEn}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onInspectCase(focusedCase)}
                  className="btn-tactile min-h-[34px] px-3 text-xs font-semibold rounded-lg bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isZh ? '查看提示词' : 'Inspect Prompt'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCopyPrompt(focusedCase)}
                  className={`btn-tactile min-h-[34px] px-3 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    isDarkSurface
                      ? 'border-white/15 hover:bg-white/10 text-zinc-100'
                      : 'border-zinc-900/15 hover:bg-zinc-900/6 text-zinc-900'
                  }`}
                >
                  {copiedId === focusedCase.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                      <span>{isZh ? '已复制' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isZh ? '复制' : 'Copy'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Row 1: Curated Exhibition Theme Switcher & 2-Minute Continuous Rotation Controls */}
          <div
            className={`pb-2 border-b flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 ${borderSubtleClass}`}
          >
            <div
              role="group"
              aria-label={isZh ? '切换第一展馆主题' : 'Switch Pavilion Exhibition Theme'}
              className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
            >
              <button
                type="button"
                data-testid="pavilion-theme-all"
                aria-pressed={activeThemeId === 'all'}
                onClick={() => handleSelectTheme('all')}
                className={`btn-tactile min-h-[32px] px-2.5 text-[11px] sm:text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                  activeThemeId === 'all' ? activeBtnClass : inactiveBtnClass
                }`}
              >
                {isZh ? '全馆精选' : 'All Themes'}
              </button>
              {CURATED_HERO_THEMES.map((themeItem) => {
                const active = activeThemeId === themeItem.id;
                const short = PAVILION_THEME_SHORT_LABELS[themeItem.id];
                const label = short
                  ? isZh
                    ? short.zh
                    : short.en
                  : isZh
                    ? themeItem.titleZh
                    : themeItem.titleEn;
                return (
                  <button
                    key={themeItem.id}
                    type="button"
                    data-testid={`pavilion-theme-${themeItem.id}`}
                    aria-pressed={active}
                    onClick={() => handleSelectTheme(themeItem.id)}
                    className={`btn-tactile min-h-[32px] px-2.5 text-[11px] sm:text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                      active ? activeBtnClass : inactiveBtnClass
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="pavilion-countdown"
                className={`text-[11px] font-mono tabular-nums px-2 py-1 rounded-md border ${borderSubtleClass} ${subtleTextClass} whitespace-nowrap`}
                title={
                  isZh
                    ? '每 2 分钟自动轮换下一组展馆主图'
                    : 'Artworks rotate automatically every 2 minutes'
                }
              >
                {isZh ? `2分钟轮换 ${countdownText}` : `Auto ${countdownText}`}
              </span>
              <button
                type="button"
                data-testid="pavilion-pause-rotation"
                aria-pressed={rotationPaused}
                onClick={() => setRotationPaused((p) => !p)}
                aria-label={
                  rotationPaused
                    ? isZh
                      ? '恢复每 2 分钟自动轮换'
                      : 'Resume 2-minute artwork rotation'
                    : isZh
                      ? '暂停自动轮换'
                      : 'Pause 2-minute artwork rotation'
                }
                className={`btn-tactile min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg cursor-pointer ${inactiveBtnClass}`}
              >
                {rotationPaused ? (
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                data-testid="pavilion-rotate-now"
                onClick={handleRotateNow}
                className={`btn-tactile min-h-[32px] px-2.5 text-[11px] sm:text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isDarkSurface
                    ? 'border-white/15 hover:bg-white/10 text-zinc-100'
                    : 'border-zinc-900/15 hover:bg-zinc-900/6 text-zinc-900'
                }`}
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>{isZh ? '立即换一批' : 'Next Set'}</span>
              </button>
            </div>
          </div>

          {/* Row 2: Compact Architectural Scene, Studio Lighting, Exploded View & Camera Controls */}
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-2.5 gap-y-2">
            {/* 1. Three Curated Architectural Scenes */}
            <div
              role="group"
              aria-label={isZh ? '空间场景模式' : '3D Scene Modes'}
              className="flex items-center gap-1"
            >
              {PAVILION_SCENE_MODES.map((m) => {
                const active = sceneMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectMode(m.id)}
                    className={`btn-tactile min-h-[34px] px-2.5 sm:px-3 text-xs rounded-lg whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                      active ? activeBtnClass : inactiveBtnClass
                    }`}
                  >
                    {isZh ? m.labelZh : m.labelEn}
                  </button>
                );
              })}
            </div>

            <span className={`hidden md:block w-px h-5 ${dividerClass}`} aria-hidden="true" />

            {/* 2. Studio Lighting Presets */}
            <div
              role="group"
              aria-label={isZh ? '影棚布光氛围' : 'Lighting Mood'}
              className="flex items-center gap-1"
            >
              {(['daylight', 'darkroom', 'golden'] as PavilionLightingPreset[]).map((presetId) => {
                const cfg = PAVILION_LIGHTING_CONFIGS[presetId];
                const active = lighting === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectLighting(presetId)}
                    className={`btn-tactile min-h-[34px] px-2.5 text-xs rounded-lg whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                      active ? activeBtnClass : inactiveBtnClass
                    }`}
                  >
                    {isZh ? cfg.labelZh : cfg.labelEn}
                  </button>
                );
              })}
            </div>

            <span className={`hidden lg:block w-px h-5 ${dividerClass}`} aria-hidden="true" />

            {/* 3. Exploded Sculpture Slider */}
            <label className="flex items-center gap-2 text-xs min-w-[155px]">
              <span className={`whitespace-nowrap font-medium ${subtleTextClass}`}>
                {isZh ? '结构拆解' : 'Explode'}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(explodeRatio * 100)}
                onChange={(e) => handleExplodeChange(Number(e.target.value) / 100)}
                aria-label={isZh ? '中心雕塑分层拆解比例' : 'Sculpture exploded view ratio'}
                className="w-20 sm:w-24 accent-[#F5C400] cursor-pointer"
              />
              <span className="font-mono text-[11px] tabular-nums w-8 text-right">
                {Math.round(explodeRatio * 100)}%
              </span>
            </label>

            <span className={`hidden lg:block w-px h-5 ${dividerClass}`} aria-hidden="true" />

            {/* 4. Camera Presets & Artwork Stepper */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleStepArtwork(-1)}
                aria-label={isZh ? '聚焦上一件作品' : 'Previous Artwork'}
                title={isZh ? '上一件作品 (←)' : 'Previous Artwork (←)'}
                className={`btn-tactile min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg cursor-pointer ${inactiveBtnClass}`}
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleStepArtwork(1)}
                aria-label={isZh ? '聚焦下一件作品' : 'Next Artwork'}
                title={isZh ? '下一件作品 (→)' : 'Next Artwork (→)'}
                className={`btn-tactile min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg cursor-pointer ${inactiveBtnClass}`}
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('sculpture')}
                className={`btn-tactile min-h-[34px] px-2.5 text-xs rounded-lg whitespace-nowrap cursor-pointer ${inactiveBtnClass}`}
              >
                {isZh ? '中心雕塑' : 'Sculpture'}
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('overview')}
                aria-label={isZh ? '重置全景视角' : 'Reset Overview Camera'}
                title={isZh ? '全景视角 (R)' : 'Reset Overview (R)'}
                className={`btn-tactile min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg cursor-pointer ${inactiveBtnClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
