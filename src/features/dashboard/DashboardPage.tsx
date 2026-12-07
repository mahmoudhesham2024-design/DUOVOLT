import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bot,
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
import {
  AiCoachOrb,
  HeroAmbientGraphic,
  MiniSparkline,
  RestDayIllustration,
} from '@/components/ui/BrandGraphics';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { MuscleAnatomyMap } from '@/components/ui/MuscleAnatomyMap';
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
      // Graceful fallback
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

  const todayMuscles = useMemo(() => {
    if (!todaySplitDay || todaySplitDay.is_rest_day) return [];
    const set = new Set<string>();
    for (const ex of todaySplitDay.day_exercises) {
      const mg = ex.exercise?.muscle_group ?? ex.custom_exercise?.muscle_group;
      if (mg) set.add(mg);
    }
    return [...set];
  }, [todaySplitDay]);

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

  const recentVolumeSpark = useMemo(() => {
    const recent = [...(bundle?.sessions ?? [])].slice(0, 7).reverse();
    return recent.map((s) => Number(s.total_volume || 0));
  }, [bundle]);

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

  const handleHeroPointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    e.currentTarget.style.setProperty('--spot-x', `${x.toFixed(1)}%`);
    e.currentTarget.style.setProperty('--spot-y', `${y.toFixed(1)}%`);
  };

  if (!authLoading && !user) {
    return <WelcomeLanding />;
  }

  const displayName = profile?.display_name?.trim();
  const todaySetsCount = (todaySplitDay?.day_exercises ?? []).reduce(
    (s, e) => s + e.prescribed_sets,
    0
  );

  return (
    <div className="space-y-6">
      <OnboardingBanner onProvisioned={() => void loadDashboard()} />

      {/* ASYMMETRIC EDITORIAL BENTO GRID (CR-003 v3.0) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 1. Large Signature Hero Bento Tile (8 cols) with Interactive Muscle Anatomy Map */}
        <Card
          elevated
          onMouseMove={handleHeroPointerMove}
          className="duovolt-hud-tile relative overflow-hidden border-accent/35 p-6 sm:p-8 lg:col-span-8 dv-animate-in"
        >
          <div className="duovolt-spotlight pointer-events-none absolute inset-0" aria-hidden="true" />
          <HeroAmbientGraphic className="pointer-events-none absolute bottom-0 end-0 hidden w-80 opacity-40 md:block" />

          <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className="space-y-4 md:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent" className="font-mono uppercase">
                  {formatDate(new Date(), { weekday: 'long', month: 'short', day: 'numeric' })}
                </Badge>
                {activeSplit ? <Badge tone="neutral">{activeSplit.name}</Badge> : null}
              </div>

              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl">
                {displayName
                  ? `${t('dashboard.welcomeBackPrefix')}, ${displayName}`
                  : t('dashboard.welcomeTitle')}
              </h1>

              {activeSplit && todaySplitDay ? (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={todaySplitDay.is_rest_day ? 'neutral' : 'success'}>
                      {todaySplitDay.is_rest_day
                        ? t('calendar.statusRest')
                        : todaySplitDay.day_label}
                    </Badge>
                    <span className="text-sm font-medium text-ink">
                      {todaySplitDay.is_rest_day
                        ? t('dashboard.todayRestTitle')
                        : t('dashboard.todayWorkoutTitle')}
                    </span>
                  </div>

                  <p className="text-sm text-ink-muted">
                    {todaySplitDay.is_rest_day
                      ? t('dashboard.todayRestDesc')
                      : `${todaySplitDay.day_exercises.length} ${t('workouts.exercisesUnit')} · ${todaySetsCount} ${t('workouts.setsUnit')}`}
                  </p>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {!todaySplitDay.is_rest_day ? (
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() =>
                          navigate(
                            `/live-workout?splitId=${activeSplit.id}&dayId=${todaySplitDay.id}`
                          )
                        }
                      >
                        <Play className="h-4 w-4" />
                        {t('dashboard.startTodayCta')}
                      </Button>
                    ) : null}
                    <Link to="/workouts">
                      <Button variant="secondary" size="lg">
                        <Dumbbell className="h-4 w-4" />
                        {t('nav.workouts')}
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-ink-muted">{t('dashboard.welcomeSubtitle')}</p>
              )}
            </div>

            {/* Interactive SVG Muscle Anatomy Map or Rest Day Artwork */}
            <div className="flex items-center justify-center md:col-span-5">
              {todaySplitDay?.is_rest_day ? (
                <div className="flex flex-col items-center gap-2 text-center">
                  <RestDayIllustration className="h-32 w-44" />
                  <span className="font-mono text-xs text-ink-muted">
                    {t('calendar.statusRest')}
                  </span>
                </div>
              ) : (
                <MuscleAnatomyMap activeMuscles={todayMuscles} compact />
              )}
            </div>
          </div>
        </Card>

        {/* 2. Tall Vertical Energy / Consistency Ring Tile (4 cols) */}
        <Card className="duovolt-hud-tile flex flex-col items-center justify-between gap-5 p-6 text-center lg:col-span-4 dv-animate-in dv-stagger-1">
          <div className="flex w-full items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-ink-muted">
              {t('dashboard.kpiStreak')}
            </span>
            <Flame className="h-5 w-5 text-accent" />
          </div>

          <ProgressRing
            value={attendance30d}
            size={136}
            strokeWidth={10}
            label={`${formatNumber(activeStreak)}`}
            sublabel={t('dashboard.daysUnit')}
          />

          <div className="w-full space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted">{t('calendar.attendance30d')}</span>
              <span className="font-mono font-semibold text-accent">
                {formatNumber(attendance30d)}%
              </span>
            </div>
            <Link to="/calendar" className="block">
              <Button variant="secondary" size="sm" className="w-full">
                <CalendarDays className="h-3.5 w-3.5" />
                {t('nav.calendar')}
              </Button>
            </Link>
          </div>
        </Card>

        {/* 3. Tactile Bento KPI Tiles Row */}
        <Card className="duovolt-card-interactive flex flex-col justify-between gap-3 lg:col-span-4 dv-animate-in dv-stagger-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">{t('dashboard.kpiVolume')}</span>
            <BarChart3 className="h-4 w-4 text-accent" />
          </div>
          <p className="font-mono text-3xl font-bold tabular-nums text-ink">
            {loading ? '…' : `${formatNumber(weeklyVolume)}`}{' '}
            <span className="text-sm font-normal text-ink-muted">{t('dashboard.kgUnit')}</span>
          </p>
          <MiniSparkline values={recentVolumeSpark} />
        </Card>

        <Card className="duovolt-card-interactive flex flex-col justify-between gap-3 lg:col-span-3 dv-animate-in dv-stagger-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              {t('dashboard.kpiWorkouts')}
            </span>
            <Dumbbell className="h-4 w-4 text-accent" />
          </div>
          <p className="font-mono text-3xl font-bold tabular-nums text-ink">
            {loading ? '…' : formatNumber(bundle?.sessions.length ?? 0)}
          </p>
          <Link to="/analytics" className="text-xs font-medium text-accent hover:underline">
            {t('nav.analytics')} →
          </Link>
        </Card>

        <Card className="duovolt-card-interactive flex flex-col justify-between gap-3 lg:col-span-3 dv-animate-in dv-stagger-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">
              {t('dashboard.kpiBodyWeight')}
            </span>
            <Scale className="h-4 w-4 text-accent" />
          </div>
          <p className="font-mono text-2xl font-bold tabular-nums text-ink">
            {loading
              ? '…'
              : bundle?.latestWeightKg !== null && bundle?.latestWeightKg !== undefined
              ? `${formatNumber(bundle.latestWeightKg)} ${t('dashboard.kgUnit')}`
              : t('dashboard.notLogged')}
          </p>
          <Link to="/body-progress" className="text-xs font-medium text-accent hover:underline">
            {t('nav.bodyProgress')} →
          </Link>
        </Card>

        {/* Quick AI Coach Luminous Tile */}
        <Card className="duovolt-card-interactive flex flex-col items-center justify-between gap-2 text-center lg:col-span-2 dv-animate-in dv-stagger-4">
          <AiCoachOrb className="h-12 w-12" />
          <p className="font-display text-xs font-semibold text-ink">{t('nav.aiCoach')}</p>
          <Link to="/ai-coach" className="w-full">
            <Button variant="secondary" size="sm" className="w-full">
              <Bot className="h-3.5 w-3.5" />
              {t('aiCoach.openShort')}
            </Button>
          </Link>
        </Card>
      </div>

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

      {/* Empty Split CTA only when user has no active split */}
      {!activeSplit ? (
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
      ) : null}
    </div>
  );
};
