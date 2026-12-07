import React from 'react';
import { Check, Globe, Moon, Palette, Sun } from 'lucide-react';
import { useI18n } from '@/app/providers/I18nProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export const SettingsPage: React.FC = () => {
  const { t, language, setLanguage } = useI18n();
  const { themeId, setThemeId, colorMode, setColorMode, themes } = useTheme();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
          {t('nav.settings')}
        </h1>
      </header>

      {/* Theme Selection */}
      <Card className="space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <Palette className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t('themes.sectionTitle')}
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">{t('themes.sectionSubtitle')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {themes.map((theme) => {
            const isSelected = theme.id === themeId;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => setThemeId(theme.id)}
                className={`flex flex-col rounded-card border p-4 text-start transition-all ${
                  isSelected
                    ? 'border-accent bg-accent/10 ring-1 ring-accent'
                    : 'border-border bg-surface-elevated/60 hover:border-ink-muted/50'
                }`}
              >
                <div className="mb-3 flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-4 w-4 rounded-full border border-border"
                      style={{ backgroundColor: theme.previewBg }}
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-border"
                      style={{ backgroundColor: theme.previewSurface }}
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-border"
                      style={{ backgroundColor: theme.previewAccent }}
                    />
                  </div>
                  {isSelected ? (
                    <Badge tone="accent">
                      <Check className="h-3 w-3" />
                      {t('themes.active')}
                    </Badge>
                  ) : null}
                </div>
                <p className="font-display text-base font-semibold text-ink">
                  {t(theme.nameKey)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {t(theme.descriptionKey)}
                </p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-sm font-medium text-ink">{t('themes.modeLabel')}</span>
          <div className="flex gap-2">
            <Button
              variant={colorMode === 'light' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setColorMode('light')}
            >
              <Sun className="h-4 w-4" />
              {t('themes.light')}
            </Button>
            <Button
              variant={colorMode === 'dark' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setColorMode('dark')}
            >
              <Moon className="h-4 w-4" />
              {t('themes.dark')}
            </Button>
          </div>
        </div>
      </Card>

      {/* Language & Direction */}
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t('language.sectionTitle')}
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">{t('language.sectionSubtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            variant={language === 'en' ? 'primary' : 'secondary'}
            onClick={() => setLanguage('en')}
          >
            {t('language.en')}
          </Button>
          <Button
            variant={language === 'ar' ? 'primary' : 'secondary'}
            onClick={() => setLanguage('ar')}
          >
            {t('language.ar')}
          </Button>
        </div>
      </Card>
    </div>
  );
};
