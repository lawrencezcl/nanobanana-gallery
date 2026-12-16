import { useCallback, useEffect, useState } from 'react';
import {
  PWA_DISMISS_STORAGE_KEY,
  detectPwaPlatform,
  recordVisitAndCount,
  shouldShowInstallBanner,
  type PwaInstallPlatform,
} from '../lib/pwa';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function readDismissedTimestamp(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PWA_DISMISS_STORAGE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [dismissedAt, setDismissedAt] = useState<number | null>(() => readDismissedTimestamp());
  const [visitCount, setVisitCount] = useState(1);

  useEffect(() => {
    // Install-ask timing: only from the 2nd distinct day-visit (AI action plan).
    setVisitCount(recordVisitAndCount());
  }, []);

  useEffect(() => {
    const checkStandalone = () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    setIsIOS(iosDevice);

    const mobileMq = window.matchMedia('(max-width: 767px)');
    setIsMobileViewport(mobileMq.matches);
    const onMqChange = (ev: MediaQueryListEvent) => setIsMobileViewport(ev.matches);
    mobileMq.addEventListener?.('change', onMqChange);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mobileMq.removeEventListener?.('change', onMqChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    const now = Date.now();
    setDismissedAt(now);
    try {
      window.localStorage.setItem(PWA_DISMISS_STORAGE_KEY, String(now));
    } catch {
      // ignore storage failure
    }
  }, []);

  const platform: PwaInstallPlatform = detectPwaPlatform(
    typeof window !== 'undefined' ? window.navigator.userAgent : '',
    isInstalled,
    Boolean(deferredPrompt),
  );

  const showMobileBanner =
    (Boolean(deferredPrompt) || (isIOS && isMobileViewport)) &&
    shouldShowInstallBanner({
      isInstalled,
      dismissedAt,
      nowMs: Date.now(),
      visitCount,
    });

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    platform,
    showMobileBanner,
    install,
    dismissBanner,
  };
}
