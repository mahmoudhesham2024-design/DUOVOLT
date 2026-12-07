import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Camera,
  Dumbbell,
  Flame,
  LogIn,
  Palette,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Badge } from '@/components/ui/Badge';
import { HeroAmbientGraphic } from '@/components/ui/BrandGraphics';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DuovoltLogo } from '@/components/ui/DuovoltLogo';

export const WelcomeLanding: React.FC = () => {
  const { t } = useI18n();
  const { themeId, setThemeId, themes } = useTheme();

  const highlights = [
    {
      icon: Flame,
      title: t('landing.featLiveTitle'),
      desc: t('landing.featLiveDesc'),
    },
    {
      icon: ShieldCheck,
      title: t('landing.featPrivacyTitle'),
      desc: t('landing.featPrivacyDesc'),
    },
    {
      icon: Camera,
      title: t('landing.featVaultTitle'),
      desc: t('landing.featVaultDesc'),
    },
    {
      icon: Bot,
      title: t('landing.featAiTitle'),
      desc: t('landing.featAiDesc'),
    },
  ];

  return (
    <div className="space-y-8 pb-6">
      {/* Hero Banner */}
      <Card
        elevated
        className="relative overflow-hidden border-accent/30 px-6 py-10 sm:px-10 sm:py-14 dv-animate-in"
      >
        {/* Ambient Glow Orbs */}
        <div
          className="dv-ambient-orb pointer-events-none absolute -end-20 -top-20 h-64 w-64 rounded-full bg-accent/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -start-16 h-56 w-56 rounded-full bg-accent-strong/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex items-center gap-3">
              <DuovoltLogo size={46} />
              <div>
                <Badge tone="accent">{t('brand.tagline')}</Badge>
              </div>
            </div>

            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-5xl">
              {t('landing.heroTitle')}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
              {t('landing.heroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/auth/register">
                <Button variant="primary" size="lg">
                  <UserPlus className="h-4 w-4" />
                  {t('landing.createAccountCta')}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Button>
              </Link>
              <Link to="/auth/login">
                <Button variant="secondary" size="lg">
                  <LogIn className="h-4 w-4" />
                  {t('nav.signIn')}
                </Button>
              </Link>
            </div>
          </div>

          <div className="hidden lg:col-span-5 lg:flex lg:flex-col lg:items-end lg:justify-center">
            <HeroAmbientGraphic className="w-full max-w-sm" />
            <div className="mt-4 flex items-center gap-2 rounded-control border border-border bg-surface/80 px-3 py-2 text-xs text-ink-muted backdrop-blur">
              <Dumbbell className="h-4 w-4 text-accent" />
              <span>{t('landing.heroBadgeNote')}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Interactive Live Theme Showcase */}
      <Card className="space-y-4 dv-animate-in dv-stagger-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-accent" />
            <h2 className="font-display text-base font-semibold text-ink">
              {t('landing.themeShowcaseTitle')}
            </h2>
          </div>
          <span className="text-xs text-ink-muted">{t('landing.themeShowcaseHint')}</span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {themes.map((th) => {
            const active = th.id === themeId;
            return (
              <button
                key={th.id}
                type="button"
                onClick={() => setThemeId(th.id)}
                className={`duovolt-card-interactive flex items-center justify-between rounded-card border p-3.5 text-start transition-all ${
                  active
                    ? 'border-accent bg-accent/10 ring-1 ring-accent'
                    : 'border-border bg-surface-elevated/50 hover:border-ink-muted/40'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-ink">{t(th.nameKey)}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-ink-muted">
                    {t(th.descriptionKey)}
                  </p>
                </div>
                <div className="ms-3 flex shrink-0 items-center gap-1">
                  <span
                    className="h-4 w-4 rounded-full border border-border"
                    style={{ backgroundColor: th.previewBg }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-border"
                    style={{ backgroundColor: th.previewAccent }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Privacy-First Feature Highlights */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {highlights.map(({ icon: Icon, title, desc }, idx) => (
          <Card
            key={title}
            className={`duovolt-card-interactive space-y-3 dv-animate-in dv-stagger-${idx + 1}`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-control bg-accent/15 text-accent">
              <Icon className="h-5 w-5" />
            </div>
            <h3 className="font-display text-sm font-semibold text-ink">{title}</h3>
            <p className="text-xs leading-relaxed text-ink-muted">{desc}</p>
          </Card>
        ))}
      </section>
    </div>
  );
};
