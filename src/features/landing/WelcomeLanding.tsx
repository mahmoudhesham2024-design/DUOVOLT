import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Camera,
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
import { MuscleAnatomyMap } from '@/components/ui/MuscleAnatomyMap';

const DEMO_ANATOMY_MUSCLES = ['chest', 'back', 'shoulders', 'quads'] as const;

export const WelcomeLanding: React.FC = () => {
  const { t } = useI18n();
  const { themeId, setThemeId, themes } = useTheme();

  const handleSpotlight = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    e.currentTarget.style.setProperty('--spot-x', `${x.toFixed(1)}%`);
    e.currentTarget.style.setProperty('--spot-y', `${y.toFixed(1)}%`);
  };

  const highlights = [
    { icon: Flame, title: t('landing.featLiveTitle'), desc: t('landing.featLiveDesc') },
    { icon: ShieldCheck, title: t('landing.featPrivacyTitle'), desc: t('landing.featPrivacyDesc') },
    { icon: Camera, title: t('landing.featVaultTitle'), desc: t('landing.featVaultDesc') },
    { icon: Bot, title: t('landing.featAiTitle'), desc: t('landing.featAiDesc') },
  ];

  return (
    <div className="space-y-8 pb-6">
      {/* Full-Bleed Atmospheric Hero with Interactive Muscle Map + 3-World Theme Switcher */}
      <Card
        elevated
        onMouseMove={handleSpotlight}
        className="duovolt-hud-tile relative overflow-hidden border-accent/35 px-6 py-10 sm:px-10 sm:py-14 dv-animate-in"
      >
        <div className="duovolt-spotlight pointer-events-none absolute inset-0" aria-hidden="true" />
        <div
          className="dv-ambient-orb pointer-events-none absolute -end-20 -top-20 h-72 w-72 rounded-full bg-accent/15 blur-3xl"
          aria-hidden="true"
        />
        <HeroAmbientGraphic className="pointer-events-none absolute bottom-0 start-0 w-96 opacity-35" />

        <div className="relative z-10 grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-3">
              <DuovoltLogo size={48} />
              <Badge tone="accent" className="font-mono tracking-wider">
                {t('brand.tagline')}
              </Badge>
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-6xl">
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

            {/* Live 3-World Theme Switcher directly inside Hero */}
            <div className="space-y-2.5 border-t border-border/70 pt-5">
              <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
                <Palette className="h-3.5 w-3.5 text-accent" />
                <span>{t('landing.themeShowcaseTitle')}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {themes.map((th) => {
                  const active = th.id === themeId;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setThemeId(th.id)}
                      className={`inline-flex items-center gap-2 rounded-control border px-3 py-1.5 text-xs font-medium transition-all ${
                        active
                          ? 'border-accent bg-accent text-accent-contrast shadow-sm'
                          : 'border-border bg-surface/80 text-ink hover:border-accent/60'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-border"
                        style={{ backgroundColor: th.previewAccent }}
                      />
                      <span>{t(th.nameKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Muscle Anatomy Showcase */}
          <div className="flex flex-col items-center justify-center rounded-card border border-border/70 bg-surface/65 p-5 backdrop-blur lg:col-span-5">
            <MuscleAnatomyMap activeMuscles={DEMO_ANATOMY_MUSCLES} />
            <p className="mt-3 text-center text-[11px] text-ink-muted">
              {t('landing.heroBadgeNote')}
            </p>
          </div>
        </div>
      </Card>

      {/* Asymmetric Feature Showcase Bento */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {highlights.map(({ icon: Icon, title, desc }, idx) => (
          <Card
            key={title}
            className={`duovolt-card-interactive space-y-3 dv-animate-in dv-stagger-${idx + 1}`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-control bg-accent/15 text-accent">
              <Icon className="h-5 w-5" />
            </div>
            <h2 className="font-display text-sm font-semibold text-ink">{title}</h2>
            <p className="text-xs leading-relaxed text-ink-muted">{desc}</p>
          </Card>
        ))}
      </section>
    </div>
  );
};
