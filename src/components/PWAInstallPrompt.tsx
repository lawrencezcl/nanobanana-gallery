import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import type { Language } from '../types/case';
import { getCurrentSiteBrand } from '../lib/siteBrand';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'header' | 'footer';
}

export function PWAInstallButton({ lang, variant = 'header' }: PWAInstallButtonProps) {
  const isZh = lang === 'zh';
  const siteBrand = useMemo(() => getCurrentSiteBrand(), []);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    if (!showGuideModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuideModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuideModal]);

  // Suppress button cleanly when already running in standalone installed PWA mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const label = isInstallable
    ? isZh
      ? '安装 App'
      : 'Install App'
    : isIOS
      ? isZh
        ? '添加到桌面'
        : 'Add to Home'
      : isZh
        ? '安装桌面版'
        : 'Install App';

  return (
    <>
      <button
        type="button"
        data-testid={variant === 'header' ? 'pwa-install-btn' : 'pwa-install-footer-btn'}
        onClick={handleClick}
        aria-label={isZh ? `将 ${siteBrand.brandName} 安装到主屏幕` : `Install ${siteBrand.brandName} App`}
        className={
          variant === 'header'
            ? 'btn-tactile min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 bg-zinc-100/90 dark:bg-zinc-800/90 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-[var(--border-hairline)] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]'
            : 'inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-[#CA8A04] dark:text-[#F5C400]" aria-hidden="true" />
        <span className={variant === 'header' ? 'hidden md:inline' : ''}>{label}</span>
        {variant === 'header' && <span className="md:hidden">{isZh ? '装桌面' : 'App'}</span>}
      </button>

      {showGuideModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            data-testid="pwa-install-guide-modal"
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4"
            onClick={() => setShowGuideModal(false)}
          >
          <div
            className="modal-enter w-full max-w-sm rounded-2xl bg-[var(--surface-card)] border border-[var(--border-hairline)] shadow-[var(--shadow-modal)] p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt={siteBrand.brandName}
                  width={44}
                  height={44}
                  className="w-11 h-11 rounded-xl border border-[var(--border-hairline)] shrink-0"
                />
                <div className="min-w-0">
                  <h2
                    id="pwa-guide-title"
                    className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50 leading-tight"
                  >
                    {isIOS
                      ? isZh
                        ? `将 ${siteBrand.brandName} 添加到主屏幕`
                        : `Install ${siteBrand.brandName} on iOS`
                      : isZh
                        ? `安装 ${siteBrand.brandName} 桌面应用`
                        : `Install ${siteBrand.brandName} App`}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {isZh ? '全屏无地址栏 · 支持离线查看收藏夹' : 'Full-screen standalone · Offline bookmarks'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label={isZh ? '关闭弹窗' : 'Close dialog'}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-mono text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span className="leading-relaxed">
                    {isZh ? (
                      <>
                        轻点 Safari 底部工具栏的{' '}
                        <strong className="inline-flex items-center gap-1 text-zinc-950 dark:text-white">
                          <Share className="w-3.5 h-3.5 inline" aria-hidden="true" />
                          分享
                        </strong>{' '}
                        按钮。
                      </>
                    ) : (
                      <>
                        Tap the{' '}
                        <strong className="inline-flex items-center gap-1 text-zinc-950 dark:text-white">
                          <Share className="w-3.5 h-3.5 inline" aria-hidden="true" />
                          Share
                        </strong>{' '}
                        button in the Safari toolbar.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-mono text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="leading-relaxed">
                    {isZh ? (
                      <>
                        向下滑动并点击{' '}
                        <strong className="inline-flex items-center gap-1 text-zinc-950 dark:text-white">
                          <PlusSquare className="w-3.5 h-3.5 inline" aria-hidden="true" />
                          添加到主屏幕
                        </strong>
                        ，然后点右上角「添加」。
                      </>
                    ) : (
                      <>
                        Scroll down and tap{' '}
                        <strong className="inline-flex items-center gap-1 text-zinc-950 dark:text-white">
                          <PlusSquare className="w-3.5 h-3.5 inline" aria-hidden="true" />
                          Add to Home Screen
                        </strong>
                        , then tap Add.
                      </>
                    )}
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-mono text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span className="leading-relaxed">
                    {isZh
                      ? '在 Chrome / Edge 浏览器地址栏右侧点击「安装」图标，或在手机浏览器右上角菜单选择「安装应用 / 添加到主屏幕」。'
                      : 'Click the Install icon in the Chrome/Edge address bar, or open the browser menu and select "Install app" / "Add to Home screen".'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-mono text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="leading-relaxed">
                    {isZh
                      ? '安装后即可像原生 App 一样从桌面全屏启动，弱网或离线时也能随时查阅与复制已收藏提示词。'
                      : 'Launch full-screen directly from your home screen or dock, with instant offline access to cached prompts and saved bookmarks.'}
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="btn-tactile w-full min-h-[42px] rounded-xl bg-zinc-950 dark:bg-[#F5C400] text-white dark:text-zinc-950 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {isZh ? '知道了' : 'Got it'}
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

interface MobileInstallBannerProps {
  lang: Language;
  hidden?: boolean;
}

export function MobileInstallBanner({ lang, hidden = false }: MobileInstallBannerProps) {
  const isZh = lang === 'zh';
  const siteBrand = useMemo(() => getCurrentSiteBrand(), []);
  const { isInstallable, isIOS, showMobileBanner, install, dismissBanner } = usePWAInstall();
  const [showIosSteps, setShowIosSteps] = useState(false);

  if (hidden || !showMobileBanner) return null;

  return (
    <div
      data-testid="pwa-install-banner"
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+74px)] sm:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:w-[360px] z-40 rounded-2xl bg-zinc-950 text-zinc-50 border border-zinc-800 shadow-2xl p-3.5"
    >
      <div className="flex items-center gap-3">
        <img
          src="/pwa-192x192.png"
          alt={siteBrand.brandName}
          width={40}
          height={40}
          className="w-10 h-10 rounded-xl border border-zinc-800 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-xs font-bold text-white truncate">
            {isZh ? `安装 ${siteBrand.brandName}` : `Install ${siteBrand.brandName}`}
          </p>
          <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
            {isZh ? '主屏幕全屏秒开 · 离线可看收藏夹' : 'Full-screen app · Offline saved prompts'}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (isInstallable) {
              await install();
            } else if (isIOS) {
              setShowIosSteps((prev) => !prev);
            }
          }}
          className="btn-tactile min-h-[34px] px-3 rounded-lg bg-[#F5C400] hover:bg-[#E5B800] text-zinc-950 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isZh ? '安装' : 'Install'}</span>
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label={isZh ? '暂不安装' : 'Dismiss install prompt'}
          className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {showIosSteps && isIOS && (
        <div className="mt-3 pt-2.5 border-t border-zinc-800 text-[11px] text-zinc-300 leading-relaxed flex items-center gap-2">
          <Share className="w-3.5 h-3.5 text-[#F5C400] shrink-0" aria-hidden="true" />
          <span>
            {isZh
              ? '点底部 Safari「分享」图标 → 选择「添加到主屏幕」即可全屏使用。'
              : 'Tap Safari Share below, then select "Add to Home Screen".'}
          </span>
        </div>
      )}
    </div>
  );
}

interface OfflineIndicatorProps {
  lang: Language;
  savedCount: number;
  onOpenSaved: () => void;
}

export function OfflineIndicator({ lang, savedCount, onOpenSaved }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();
  const isZh = lang === 'zh';

  if (isOnline) return null;

  return (
    <div
      role="status"
      data-testid="pwa-offline-indicator"
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+72px)] sm:bottom-5 left-3 sm:left-5 z-40 flex items-center gap-2.5 rounded-xl bg-zinc-950 text-zinc-100 border border-[#F5C400]/60 px-3.5 py-2 text-xs shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F5C400] shrink-0" aria-hidden="true" />
      <span>
        {isZh
          ? '离线模式 · 正在使用本地缓存数据'
          : 'Offline Mode · Using cached prompts'}
      </span>
      {savedCount > 0 && (
        <button
          type="button"
          onClick={onOpenSaved}
          className="px-2 py-0.5 rounded-md bg-[#F5C400] text-zinc-950 font-semibold text-[11px] cursor-pointer"
        >
          {isZh ? `查看收藏 (${savedCount})` : `Saved (${savedCount})`}
        </button>
      )}
    </div>
  );
}
