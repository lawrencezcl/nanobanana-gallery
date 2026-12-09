import type { Language } from '../types/case';
import { TRANSLATIONS } from '../i18n/translations';

export type AppRoute = 'explore' | 'categories' | 'admin' | 'about';

interface HeaderProps {
  lang: Language;
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onToggleLang: () => void;
}

export function Header({ lang, route, onNavigate, onToggleLang }: HeaderProps) {
  const t = TRANSLATIONS[lang];

  // Public navigation strictly excludes /admin so end-users never see or access backend management
  const navItems: { id: AppRoute; label: string; shortLabel: string; href: string }[] = [
    { id: 'explore', label: t.nav.explore, shortLabel: lang === 'zh' ? '灵感' : 'Explore', href: '/' },
    { id: 'categories', label: t.nav.categories, shortLabel: lang === 'zh' ? '分类' : 'Topics', href: '/categories' },
    { id: 'about', label: t.nav.about, shortLabel: lang === 'zh' ? '合规' : 'About', href: '/about' },
  ];

  return (
    <header className="sticky top-0 z-40 h-15 bg-[#FAFAFA]/95 backdrop-blur-md border-b border-zinc-200/90">
      <div className="max-w-[1760px] mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('explore');
          }}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-sm"
        >
          BananaGallery<span className="text-zinc-400 font-medium">.art</span>
        </a>

        {/* Zone 2: 3 Clean Public Single-Line Navigation Links */}
        <nav aria-label="Primary" className="flex items-center gap-4 sm:gap-8">
          {navItems.map((item) => {
            const active = route === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 ${
                  active
                    ? 'text-zinc-950 border-[#EAB308]'
                    : 'text-zinc-600 border-transparent hover:text-zinc-950 hover:border-zinc-300'
                }`}
              >
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Utility Action (Language Switch) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'zh' ? 'Switch interface to English' : '切换界面为中文'}
            className="px-3.5 py-1.5 text-xs font-semibold text-zinc-950 bg-[#F5C400] hover:bg-[#E5B800] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2"
          >
            {t.nav.langToggle}
          </button>
        </div>
      </div>
    </header>
  );
}
