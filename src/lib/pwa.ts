import type { PromptCase } from '../types/case';

export type PwaInstallPlatform = 'installed' | 'native_prompt' | 'ios_safari' | 'browser_guide';

export const PWA_DISMISS_STORAGE_KEY = 'nanobanana_pwa_banner_dismissed_v1';
export const OFFLINE_SAVED_SNAPSHOTS_KEY = 'nanobanana_saved_snapshots_v1';
const MAX_OFFLINE_SNAPSHOTS = 200;

/**
 * Classifies the best installation path for the current device/browser.
 */
export function detectPwaPlatform(
  userAgent: string,
  isStandalone: boolean,
  hasDeferredPrompt: boolean,
): PwaInstallPlatform {
  if (isStandalone) return 'installed';
  if (hasDeferredPrompt) return 'native_prompt';
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && ua.includes('mobile'))) {
    return 'ios_safari';
  }
  return 'browser_guide';
}

/**
 * Determines whether the non-intrusive mobile install banner should be visible,
 * respecting standalone mode and a configurable dismiss cooldown window.
 */
export function shouldShowInstallBanner(params: {
  isInstalled: boolean;
  dismissedAt: number | null;
  nowMs: number;
  cooldownDays?: number;
}): boolean {
  if (params.isInstalled) return false;
  if (params.dismissedAt && Number.isFinite(params.dismissedAt)) {
    const cooldownMs = (params.cooldownDays ?? 7) * 24 * 60 * 60 * 1000;
    if (params.nowMs - params.dismissedAt < cooldownMs) {
      return false;
    }
  }
  return true;
}

/**
 * Maintains a bounded offline cache of bookmarked PromptCase objects in localStorage
 * so saved prompts remain readable and copyable even without network connectivity.
 */
export function mergeOfflineBookmarkSnapshots(
  existing: Record<string, PromptCase>,
  savedIds: string[],
  loadedCases: PromptCase[],
): Record<string, PromptCase> {
  const savedSet = new Set(savedIds);
  const byId = new Map<string, PromptCase>();
  for (const item of loadedCases) {
    if (savedSet.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  const next: Record<string, PromptCase> = {};
  for (const id of savedIds.slice(0, MAX_OFFLINE_SNAPSHOTS)) {
    const fresh = byId.get(id);
    if (fresh) {
      next[id] = fresh;
    } else if (existing[id]) {
      next[id] = existing[id];
    }
  }
  return next;
}

export function loadOfflineBookmarkSnapshots(): Record<string, PromptCase> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(OFFLINE_SAVED_SNAPSHOTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, PromptCase>;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveOfflineBookmarkSnapshots(snapshots: Record<string, PromptCase>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_SAVED_SNAPSHOTS_KEY, JSON.stringify(snapshots));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Maps gallery light/dark mode to the matching browser/OS status-bar theme-color.
 */
export function getDynamicThemeColor(theme: 'light' | 'dark'): string {
  return theme === 'dark' ? '#08080A' : '#FAF9F6';
}
