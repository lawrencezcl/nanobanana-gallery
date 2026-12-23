import { useEffect, useMemo, useState } from 'react';
import { Mail } from 'lucide-react';
import type { Language } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';
import { getCurrentSiteBrand } from '../lib/siteBrand';
import { PWAInstallButton } from './PWAInstallPrompt';

export type AppRoute =
  | 'explore'
  | 'pavilion'
  | 'videos'
  | 'categories'
  | 'pricing'
  | 'login'
  | 'account'
  | 'admin'
  | 'about'
  | 'terms'
  | 'privacy'
  | 'aup';

interface HeaderProps {
  lang: Language;
  route: AppRoute;
  memberEmail?: string | null;
  onNavigate: (route: AppRoute) => void;
  onToggleLang: () => void;
  onJumpSubscribe?: () => void;
}

export function Header({
  lang,
  route,
  memberEmail,
  onNavigate,
  onToggleLang,
  onJumpSubscribe,
}: HeaderProps) {
  const t = TRANSLATIONS[lang];
  const siteBrand = useMemo(() => getCurrentSiteBrand(), []);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Scroll-linked reading progress hairline (compositor scaleX only, zero layout reads per frame)
  useEffect(() => {
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      setScrollProgress(ratio);
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [route]);

  // Public 3-zone single-row header (strictly excludes /admin; max 5 concise single-line links)
  const navItems: { id: AppRoute; label: string; shortLabel: string; href: string }[] = [
    { id: 'explore', label: t.nav.explore, shortLabel: lang === 'zh' ? '灵感' : 'Explore', href: '/' },
    { id: 'videos', label: t.nav.videos, shortLabel: lang === 'zh' ? '视频' : 'Videos', href: '/videos' },
    { id: 'pavilion', label: t.nav.pavilion, shortLabel: '3D', href: '/3d' },
    { id: 'categories', label: t.nav.categories, shortLabel: lang === 'zh' ? '分类' : 'Topics', href: '/categories' },
    { id: 'pricing', label: lang === 'zh' ? 'Pro 定价' : 'Pricing', shortLabel: lang === 'zh' ? '定价' : 'Pro', href: '/pricing' },
    memberEmail
      ? { id: 'account', label: lang === 'zh' ? '会员中心' : 'Account', shortLabel: lang === 'zh' ? '账户' : 'Account', href: '/account' }
      : { id: 'login', label: lang === 'zh' ? '登录' : 'Sign In', shortLabel: lang === 'zh' ? '登录' : 'Sign In', href: '/login' },
  ];

  return (
    <header className="sticky top-0 z-40 h-15 bg-[var(--surface-canvas)]/92 backdrop-blur-md border-b border-[var(--border-hairline)] transition-colors">
      <div className="max-w-[1760px] mx-auto h-full px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('explore');
          }}
          className="min-h-[44px] sm:min-h-[40px] inline-flex items-center font-display text-[13px] sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-[#F5C400] rounded-sm"
        >
          {siteBrand.brandStem}
          {siteBrand.brandTld && (
            <span className="hidden sm:inline text-zinc-400 dark:text-zinc-500 font-medium">
              {siteBrand.brandTld}
            </span>
          )}
        </a>

        {/* Zone 2: Public single-line navigation links (mobile uses native-like MobileBottomNav) */}
        <nav aria-label="Primary" className="hidden sm:flex items-center gap-5 lg:gap-7 min-w-0 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const active = route === item.id;
            const isPrivateAuth = item.id === 'login' || item.id === 'account';
            const cls = `min-h-[44px] sm:min-h-[40px] px-1 sm:px-1.5 inline-flex items-center text-[11px] sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-[#F5C400] cursor-pointer ${
              active
                ? 'text-zinc-950 dark:text-zinc-50 border-[#EAB308]'
                : 'text-zinc-600 dark:text-zinc-400 border-transparent hover:text-zinc-950 dark:hover:text-zinc-100 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`;
            if (isPrivateAuth) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cls}
                >
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            }
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={cls}
              >
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Digest Jump + PWA Install Trigger + Language Switch */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onJumpSubscribe && (
            <button
              type="button"
              onClick={onJumpSubscribe}
              data-testid="header-subscribe-btn"
              className="hidden md:inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-[40px] px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-[#F5C400] rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#F5C400]" aria-hidden="true" />
              <span>{lang === 'zh' ? '订阅灵感' : 'Digest'}</span>
            </button>
          )}
          <PWAInstallButton lang={lang} variant="header" />
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'zh' ? 'Switch interface to English' : '切换界面为中文'}
            className="btn-tactile min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-4 text-xs font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-lg whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-[#F5C400] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
          >
            {t.nav.langToggle}
          </button>
        </div>
      </div>

      {/* Scroll-Linked Editorial Hairline Indicator (compositor-only transform: scaleX) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-transparent overflow-hidden"
      >
        <div
          className="h-full w-full bg-[#F5C400] origin-left will-change-transform"
          style={{ transform: `scaleX(${scrollProgress.toFixed(4)})` }}
        />
      </div>
    </header>
  );
}
