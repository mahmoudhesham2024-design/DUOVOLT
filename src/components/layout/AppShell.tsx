import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Bot,
  CalendarDays,
  Camera,
  Database,
  Dumbbell,
  Flame,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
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
  mobilePrimary?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, mobilePrimary: true },
  { to: '/workouts', labelKey: 'nav.workouts', icon: Dumbbell, mobilePrimary: true },
  { to: '/live-workout', labelKey: 'nav.liveWorkout', icon: Flame, mobilePrimary: true },
  { to: '/analytics', labelKey: 'nav.analytics', icon: BarChart3 },
  { to: '/body-progress', labelKey: 'nav.bodyProgress', icon: Scale },
  { to: '/progress-photos', labelKey: 'nav.progressPhotos', icon: Camera },
  { to: '/nutrition', labelKey: 'nav.nutrition', icon: Utensils, mobilePrimary: true },
  { to: '/ai-coach', labelKey: 'nav.aiCoach', icon: Bot },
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
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileDrawerOpen]);

  const primaryMobileItems = NAV_ITEMS.filter((item) => item.mobilePrimary);

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-contrast"
      >
        {t('common.skipToContent')}
      </a>

      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 border-e border-border bg-surface/90 backdrop-blur-xl lg:flex lg:flex-col">
          <div className="flex items-center gap-3 border-b border-border px-5 py-5">
            <DuovoltLogo size={38} className="shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold tracking-wide text-ink">
                {t('brand.name')}
              </p>
              <p className="truncate text-[10px] tracking-wider text-ink-muted">
                {t('brand.tagline')}
              </p>
            </div>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label={t('brand.name')}>
            {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 rounded-control px-3 py-2 text-sm transition-all ${
                    isActive
                      ? 'bg-accent/15 font-semibold text-accent shadow-sm'
                      : 'text-ink-muted hover:bg-surface-elevated hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <span
                        className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                    ) : null}
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t(labelKey)}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-border p-4">
            <Badge tone="accent" className="w-full justify-center py-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              {t('common.privateAccountBadge')}
            </Badge>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-surface/80 px-4 py-3 backdrop-blur-xl sm:px-6">
            <div className="flex items-center gap-2.5 lg:hidden">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label={t('nav.openMenu')}
              >
                <Menu className="h-5 w-5" />
              </Button>
              <Link to="/" className="flex items-center gap-2 font-display text-base font-bold">
                <DuovoltLogo size={28} />
                <span>{t('brand.name')}</span>
              </Link>
            </div>

            <div className="hidden items-center gap-2 text-xs text-ink-muted lg:flex">
              <Activity className="h-4 w-4 text-accent" />
              <span>{t('brand.tagline')}</span>
            </div>

            <div className="flex items-center gap-2">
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

          {/* Page Outlet */}
          <main id="main-content" className="flex-1 px-4 pb-28 pt-6 sm:px-6 lg:pb-10">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Refined Floating Frosted Mobile Bottom Navigation (CR-003) */}
      <nav
        className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 rounded-card border border-border/80 bg-surface/90 p-1.5 shadow-lg backdrop-blur-xl lg:hidden"
        aria-label={t('brand.name')}
      >
        {primaryMobileItems.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-control px-1 py-1 text-[10px] transition-colors ${
                isActive ? 'bg-accent/15 font-semibold text-accent' : 'text-ink-muted'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span className="max-w-full truncate">{t(labelKey)}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-control px-1 py-1 text-[10px] text-ink-muted"
        >
          <Menu className="h-4 w-4" />
          <span>{t('nav.more')}</span>
        </button>
      </nav>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.openMenu')}
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-4">
              <span className="flex items-center gap-2 font-display text-base font-bold">
                <DuovoltLogo size={28} />
                {t('brand.name')}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label={t('nav.closeMenu')}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMobileDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-control px-3 py-2.5 text-sm ${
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
          </div>
        </div>
      ) : null}
    </div>
  );
};
