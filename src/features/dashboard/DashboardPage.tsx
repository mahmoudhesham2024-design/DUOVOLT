import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  Dumbbell,
  Flame,
  Play,
  Scale,
  Settings,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import {
  calculateAttendancePercentage,
  calculateRestAwareStreak,
  evaluateCautiousRecoveryIndicators,
} from '@/lib/consistencyEngine';
import { getLocalDateString } from '@/lib/workoutCalculations';
import { fetchConsistencyBundle, type ConsistencyDataBundle } from '@/services/phase7Service';
import { fetchUserSplits } from '@/services/workoutService';
import type { WorkoutSplit } from '@/types/workout';
import { Badge } from '@/components/ui/Badge';
import { HeroAmbientGraphic, RestDayIllustration } from '@/components/ui/BrandGraphics';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { WelcomeLanding } from '@/features/landing/WelcomeLanding';
import { OnboardingBanner } from '@/features/onboarding/OnboardingBanner';

export const DashboardPage: React.FC = () => {
  const { t, formatNumber, formatDate } = useI18n();
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const today = useMemo(() => getLocalDateString(), []);
  const todayDow = useMemo(() => new Date().getDay(), []);

  const [bundle, setBundle] = useState<ConsistencyDataBundle | null>(null);
  const [splits, setSplits] = useState<WorkoutSplit[]>([]);
  const [loading, setLoading] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!user) {
      setBundle(null);
      setSplits([]);
      return;
    }
    setLoading(true);
    try {
      const [consistency, userSplits] = await Promise.all([
        fetchConsistencyBundle(user.id),
        fetchUserSplits(user.id),
      ]);
      setBundle(consistency);
      setSplits(userSplits);
    } catch {
      // Keep graceful empty state if offline or unconfigured
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const activeSplit = useMemo(
    () => splits.find((s) => s.is_active) ?? splits[0] ?? null,
    [splits]
  );

  const todaySplitDay = useMemo(
    () => activeSplit?.split_days.find((d) => d.day_of_week === todayDow) ?? null,
    [activeSplit, todayDow]
  );

  const weeklyVolume = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    const minDate = getLocalDateString(cutoff);
    return Math.round(
      (bundle?.sessions ?? [])
        .filter((s) => s.session_date >= minDate && s.session_date <= today)
        .reduce((sum, s) => sum + Number(s.total_volume || 0), 0)
    );
  }, [bundle, today]);

  const activeStreak = useMemo(
    () =>
      calculateRestAwareStreak(
        (bundle?.sessions ?? []).map((s) => s.session_date),
        bundle?.restDayOfWeeks ?? [],
        today
      ),
    [bundle, today]
  );

  const attendance30d = useMemo(
    () =>
      calculateAttendancePercentage(
        (bundle?.sessions ?? []).map((s) => s.session_date),
        bundle?.restDayOfWeeks ?? [],
        30,
        today
      ),
    [bundle, today]
  );

  const recoveryFlags = useMemo(
    () =>
      evaluateCautiousRecoveryIndicators(
        bundle?.sessions ?? [],
        bundle?.restDayOfWeeks ?? [],
        today
      ),
    [bundle, today]
  );

  // Show premium animated Welcome / Landing screen for unauthenticated visitors (CR-003)
  if (!authLoading && !user) {
    return <WelcomeLanding />;
  }

  const kpis = [
    {
      label: t('dashboard.kpiWorkouts'),
      value: formatNumber(bundle?.sessions.length ?? 0),
      icon: Dumbbell,
    },
    {
      label: t('dashboard.kpiVolume'),
      value: `${formatNumber(weeklyVolume)} ${t('dashboard.kgUnit')}`,
      icon: BarChart3,
    },
    {
      label: t('dashboard.kpiStreak'),
      value: `${formatNumber(activeStreak)} ${t('dashboard.daysUnit')}`,
      icon: Flame,
    },
    {
      label: t('dashboard.kpiBodyWeight'),
      value:
        bundle?.latestWeightKg !== null && bundle?.latestWeightKg !== undefined
          ? `${formatNumber(bundle.latestWeightKg)} ${t('dashboard.kgUnit')}`
          : t('dashboard.notLogged'),
      icon: Scale,
    },
  ];

  const displayName = profile?.display_name?.trim();

  return (
    <div className="space-y-6">
      {/* Elevated Animated Welcome Hero Banner (CR-003) */}
      <Card
        elevated
        className="relative overflow-hidden border-accent/30 px-6 py-6 sm:px-8 dv-animate-in"
      >
        <div
          className="dv-ambient-orb pointer-events-none absolute -end-16 -top-16 h-48 w-48 rounded-full bg-accent/15 blur-3xl"
          aria-hidden="true"
        />
        <HeroAmbientGraphic className="pointer-events-none absolute bottom-0 end-0 hidden w-72 opacity-50 md:block" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="font-mono text-xs uppercase tracking-wider text-accent">
              {formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {displayName
                ? `${t('dashboard.welcomeBackPrefix')}, ${displayName}`
                : t('dashboard.welcomeTitle')}
            </h1>
            <p className="max-w-xl text-sm text-ink-muted">{t('dashboard.welcomeSubtitle')}</p>
          </div>

          <ProgressRing
            value={attendance30d}
            size={88}
            strokeWidth={7}
            label={`${formatNumber(attendance30d)}%`}
            sublabel={t('calendar.attendance30d').split(' ')[0]}
          />
        </div>
      </Card>

      <OnboardingBanner onProvisioned={() => void loadDashboard()} />

      {/* Live KPI Cards with Staggered Entrances */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon }, idx) => (
          <Card
            key={label}
            className={`duovolt-card-interactive flex items-start justify-between gap-3 dv-animate-in dv-stagger-${idx + 1}`}
          >
            <div>
              <p className="text-xs font-medium text-ink-muted">{label}</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
                {loading ? '…' : value}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
              <Icon className="h-4 w-4" />
            </div>
          </Card>
        ))}
      </section>

      {/* Cautious Recovery Banner when triggered */}
      {recoveryFlags.length > 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-warning/40 bg-warning/10 dv-animate-in">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
            <div>
              <p className="text-sm font-semibold text-ink">{t(recoveryFlags[0].titleKey)}</p>
              <p className="text-xs text-ink-muted">{t(recoveryFlags[0].descKey)}</p>
            </div>
          </div>
          <Link to="/calendar">
            <Button variant="secondary" size="sm">
              <CalendarDays className="h-4 w-4" />
              {t('nav.calendar')}
            </Button>
          </Link>
        </Card>
      ) : null}

      {/* Today's Scheduled Workout OR Empty Split CTA */}
      {activeSplit ? (
        <Card className="flex flex-wrap items-center justify-between gap-4 dv-animate-in">
          <div className="flex items-center gap-4">
            {todaySplitDay?.is_rest_day ? (
              <RestDayIllustration className="hidden h-16 w-24 shrink-0 sm:block" />
            ) : null}
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge tone="accent">{activeSplit.name}</Badge>
                {todaySplitDay ? (
                  <Badge tone={todaySplitDay.is_rest_day ? 'neutral' : 'success'}>
                    {todaySplitDay.is_rest_day
                      ? t('calendar.statusRest')
                      : todaySplitDay.day_label}
                  </Badge>
                ) : null}
              </div>
              <h2 className="font-display text-lg font-semibold text-ink">
                {todaySplitDay?.is_rest_day
                  ? t('dashboard.todayRestTitle')
                  : t('dashboard.todayWorkoutTitle')}
              </h2>
              <p className="text-sm text-ink-muted">
                {todaySplitDay?.is_rest_day
                  ? t('dashboard.todayRestDesc')
                  : `${todaySplitDay?.day_exercises.length ?? 0} ${t('workouts.exercisesUnit')} · ${(
                      todaySplitDay?.day_exercises ?? []
                    ).reduce((s, e) => s + e.prescribed_sets, 0)} ${t('workouts.setsUnit')}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {todaySplitDay && !todaySplitDay.is_rest_day ? (
              <Button
                variant="primary"
                onClick={() =>
                  navigate(`/live-workout?splitId=${activeSplit.id}&dayId=${todaySplitDay.id}`)
                }
              >
                <Play className="h-4 w-4" />
                {t('workouts.startDay')}
              </Button>
            ) : null}
            <Link to="/workouts">
              <Button variant="secondary">
                <Dumbbell className="h-4 w-4" />
                {t('nav.workouts')}
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <EmptyState
          icon={<Dumbbell className="h-6 w-6" />}
          title={t('dashboard.emptySplitTitle')}
          description={t('dashboard.emptySplitDescription')}
          action={
            <>
              <Link to="/workouts">
                <Button variant="primary">
                  <Dumbbell className="h-4 w-4" />
                  {t('dashboard.createSplitCta')}
                </Button>
              </Link>
              <Link to="/settings">
                <Button variant="secondary">
                  <Settings className="h-4 w-4" />
                  {t('dashboard.openSettingsCta')}
                </Button>
              </Link>
            </>
          }
        />
      )}
    </div>
  );
};
