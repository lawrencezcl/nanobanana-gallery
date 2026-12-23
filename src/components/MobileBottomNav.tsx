import { Bookmark, Box, Clapperboard, Compass, LayoutGrid, User } from 'lucide-react';
import type { Language } from '../types/case';
import type { AppRoute } from './Header';

interface MobileBottomNavProps {
  lang: Language;
  route: AppRoute;
  savedOnly: boolean;
  savedCount: number;
  memberEmail?: string | null;
  onNavigate: (route: AppRoute) => void;
  onOpenSaved: () => void;
}

export function MobileBottomNav({
  lang,
  route,
  savedOnly,
  savedCount,
  memberEmail,
  onNavigate,
  onOpenSaved,
}: MobileBottomNavProps) {
  const isZh = lang === 'zh';

  const tabs = [
    {
      id: 'explore',
      label: isZh ? '灵感' : 'Explore',
      icon: Compass,
      active: route === 'explore' && !savedOnly,
      onClick: () => onNavigate('explore'),
    },
    {
      id: 'categories',
      label: isZh ? '分类' : 'Topics',
      icon: LayoutGrid,
      active: route === 'categories',
      onClick: () => onNavigate('categories'),
    },
    {
      id: 'videos',
      label: isZh ? '视频' : 'Videos',
      icon: Clapperboard,
      active: route === 'videos',
      onClick: () => onNavigate('videos'),
    },
    {
      id: 'pavilion',
      label: isZh ? '3D展馆' : '3D',
      icon: Box,
      active: route === 'pavilion',
      onClick: () => onNavigate('pavilion'),
    },
    {
      id: 'saved',
      label: isZh ? '收藏' : 'Saved',
      icon: Bookmark,
      active: route === 'explore' && savedOnly,
      badge: savedCount > 0 ? savedCount : undefined,
      onClick: onOpenSaved,
    },
    {
      id: 'account',
      label: memberEmail ? (isZh ? '会员' : 'Account') : isZh ? '我的' : 'Sign In',
      icon: User,
      active: route === 'account' || route === 'login' || route === 'pricing',
      onClick: () => onNavigate(memberEmail ? 'account' : 'login'),
    },
  ];

  return (
    <nav
      aria-label={isZh ? '移动端底部导航' : 'Mobile Bottom Navigation'}
      data-testid="mobile-bottom-nav"
      className="sm:hidden fixed inset-x-0 bottom-0 z-40 bg-[var(--surface-canvas)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-6 h-15 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={tab.onClick}
              aria-current={tab.active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400] ${
                tab.active
                  ? 'text-zinc-950 dark:text-[#F5C400]'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`w-[19px] h-[19px] ${tab.active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                  aria-hidden="true"
                />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#F5C400] text-zinc-950 font-mono text-[9px] font-bold leading-[15px] text-center tabular-nums">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </span>
              <span className="leading-none truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
