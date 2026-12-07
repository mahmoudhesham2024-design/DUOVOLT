import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bot,
  CalendarDays,
  Camera,
  Database,
  Dumbbell,
  Flame,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  Scale,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import { useAuth } from '@/app/providers/AuthProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DuovoltLogo } from '@/components/ui/DuovoltLogo';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.FC<{ className?: string }>;
  primary?: boolean;
  mobileDock?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, primary: true, mobileDock: true },
  { to: '/workouts', labelKey: 'nav.workouts', icon: Dumbbell, primary: true, mobileDock: true },
  { to: '/live-workout', labelKey: 'nav.liveWorkout', icon: Flame, primary: true, mobileDock: true },
  { to: '/analytics', labelKey: 'nav.analytics', icon: BarChart3, primary: true },
  { to: '/nutrition', labelKey: 'nav.nutrition', icon: Utensils, primary: true, mobileDock: true },
  { to: '/ai-coach', labelKey: 'nav.aiCoach', icon: Bot, primary: true },
  { to: '/body-progress', labelKey: 'nav.bodyProgress', icon: Scale },
  { to: '/progress-photos', labelKey: 'nav.progressPhotos', icon: Camera },
  { to: '/calendar', labelKey: 'nav.calendar', icon: CalendarDays },
  { to: '/achievements', labelKey: 'nav.achievements', icon: Award },
  { to: '/data-management', labelKey: 'nav.dataManagement', icon: Database },
  { to: '/profile', labelKey: 'nav.profile', icon: User },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
];

export const AppShell: React.FC = () => {
  const { t, toggleLanguage } = useI18n();
  const { colorMode, toggleColorMode } = useTheme();
  const { user, signOut } = useAuth();
  const [commandDrawerOpen, setCommandDrawerOpen] = useState(false);

  useEffect(() => {
    if (!commandDrawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCommandDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandDrawerOpen]);

  const primaryDesktopItems = NAV_ITEMS.filter((i) => i.primary);
  const mobileDockItems = NAV_ITEMS.filter((i) => i.mobileDock);

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-contrast"
      >
        {t('common.skipToContent')}
      </a>

      {/* Floating Glassmorphic Top Command Bar (Non-Traditional — Zero Heavy Sidebar) */}
      <div className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
        <header className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 rounded-card border border-border/80 bg-surface/80 px-4 py-2.5 shadow-card backdrop-blur-xl">
          {/* Brand Emblem */}
          <Link to="/" className="flex items-center gap-2.5">
            <DuovoltLogo size={34} className="shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold tracking-wide text-ink leading-none">
                {t('brand.name')}
              </p>
              <p className="mt-0.5 hidden truncate font-mono text-[9px] tracking-widest text-ink-muted sm:block">
                {t('brand.tagline')}
              </p>
            </div>
          </Link>

          {/* Desktop Floating Center Navigation Pills */}
          <nav
            className="hidden items-center gap-1 rounded-control border border-border/60 bg-surface-elevated/60 p-1 xl:flex"
            aria-label={t('brand.name')}
          >
            {primaryDesktopItems.map(({ to, labelKey, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-accent text-accent-contrast shadow-sm'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(labelKey)}</span>
              </NavLink>
            ))}
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCommandDrawerOpen(true)}
              aria-label={t('nav.openMenu')}
            >
              <LayoutGrid className="h-4 w-4 text-accent" />
              <span className="hidden md:inline">{t('nav.allModules')}</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={toggleLanguage}
              aria-label={t('language.sectionTitle')}
            >
              {t('language.switchShort')}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={toggleColorMode}
              aria-label={t('themes.modeLabel')}
            >
              {colorMode === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {user ? (
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t('nav.signOut')}</span>
              </Button>
            ) : (
              <Link to="/auth/login">
                <Button variant="primary" size="sm">
                  <LogIn className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('nav.signIn')}</span>
                </Button>
              </Link>
            )}
          </div>
        </header>
      </div>

      {/* Main Content Area with Generous Editorial Breathing Room */}
      <main
        id="main-content"
        className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-6 lg:pb-12"
      >
        <Outlet />
      </main>

      {/* Mobile Floating Frosted Pill Dock */}
      <nav
        className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 rounded-card border border-border/80 bg-surface/90 p-1.5 shadow-xl backdrop-blur-xl xl:hidden"
        aria-label={t('brand.name')}
      >
        {mobileDockItems.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-control px-1 py-1 text-[10px] transition-all ${
                isActive ? 'bg-accent text-accent-contrast font-semibold' : 'text-ink-muted'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span className="max-w-full truncate">{t(labelKey)}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setCommandDrawerOpen(true)}
          className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-control px-1 py-1 text-[10px] text-ink-muted hover:text-ink"
        >
          <LayoutGrid className="h-4 w-4" />
          <span>{t('nav.more')}</span>
        </button>
      </nav>

      {/* Glassmorphic Command Navigation Drawer (Desktop & Mobile) */}
      {commandDrawerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.openMenu')}
          className="fixed inset-0 z-50 flex justify-end"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setCommandDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-80 max-w-[90vw] flex-col border-s border-border bg-surface/95 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2.5">
                <DuovoltLogo size={30} />
                <span className="font-display text-base font-bold text-ink">
                  {t('brand.name')}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCommandDrawerOpen(false)}
                aria-label={t('nav.closeMenu')}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <nav className="grid flex-1 grid-cols-1 gap-1 overflow-y-auto p-3">
              {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setCommandDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-control px-3.5 py-2.5 text-sm transition-colors ${
                      isActive
                        ? 'bg-accent/15 font-semibold text-accent'
                        : 'text-ink-muted hover:bg-surface-elevated hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(labelKey)}</span>
                </NavLink>
              ))}
            </nav>

            <div className="border-t border-border p-4">
              <Badge tone="accent" className="w-full justify-center py-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t('common.privateAccountBadge')}
              </Badge>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
