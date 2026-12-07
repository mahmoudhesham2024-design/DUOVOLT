import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Info, TrendingUp, Trophy } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import {
  aggregateVolumeByPeriod,
  buildExerciseProgression,
  evaluateProgressiveOverload,
  filterByDateRange,
} from '@/lib/analyticsEngine';
import { fetchAnalyticsBundle, type AnalyticsBundle } from '@/services/analyticsService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { MuscleAnatomyMap } from '@/components/ui/MuscleAnatomyMap';

type DateRangeOption = 30 | 90 | 180 | 'all';

export const AnalyticsPage: React.FC = () => {
  const { t, formatNumber } = useI18n();
  const { user } = useAuth();

  const [bundle, setBundle] = useState<AnalyticsBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRangeOption>(90);
  const [granularity, setGranularity] = useState<'weekly' | 'monthly'>('weekly');
  const [selectedExerciseKey, setSelectedExerciseKey] = useState<string>('');
  const [targetRepCap, setTargetRepCap] = useState<number>(10);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    fetchAnalyticsBundle(user.id)
      .then((data) => {
        setBundle(data);
        const firstKey = data.exerciseLogs[0]?.exercise_key ?? '';
        setSelectedExerciseKey((prev) => prev || firstKey);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load analytics'))
      .finally(() => setLoading(false));
  }, [user]);

  const filteredSessions = useMemo(
    () => filterByDateRange(bundle?.sessions ?? [], dateRange),
    [bundle, dateRange]
  );

  const volumeData = useMemo(
    () => aggregateVolumeByPeriod(filteredSessions, granularity),
    [filteredSessions, granularity]
  );

  const exerciseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of bundle?.exerciseLogs ?? []) {
      if (!map.has(log.exercise_key)) {
        map.set(log.exercise_key, log.exercise_name);
      }
    }
    return [...map.entries()].map(([key, name]) => ({ key, name }));
  }, [bundle]);

  const selectedLogs = useMemo(() => {
    const filtered = filterByDateRange(bundle?.exerciseLogs ?? [], dateRange);
    return filtered.filter((l) => l.exercise_key === selectedExerciseKey);
  }, [bundle, dateRange, selectedExerciseKey]);

  const progressionData = useMemo(() => buildExerciseProgression(selectedLogs), [selectedLogs]);

  const topTrainedMuscles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const log of filterByDateRange(bundle?.exerciseLogs ?? [], dateRange)) {
      if (log.muscle_group) {
        counts.set(log.muscle_group, (counts.get(log.muscle_group) ?? 0) + log.sets.filter((s) => s.is_completed).length);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([m]) => m);
  }, [bundle, dateRange]);

  const overloadSuggestions = useMemo(() => {
    const grouped = new Map<string, AnalyticsBundle['exerciseLogs']>();
    for (const log of bundle?.exerciseLogs ?? []) {
      const list = grouped.get(log.exercise_key) ?? [];
      list.push(log);
      grouped.set(log.exercise_key, list);
    }
    return [...grouped.values()]
      .map((logs) => evaluateProgressiveOverload(logs, targetRepCap))
      .filter((s) => s.exercise_name);
  }, [bundle, targetRepCap]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title={t('nav.analytics')}
          description={t('analytics.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {t('nav.analytics')}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">{t('analytics.subtitle')}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {([30, 90, 180, 'all'] as DateRangeOption[]).map((range) => (
            <Button
              key={String(range)}
              variant={dateRange === range ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setDateRange(range)}
            >
              {range === 'all' ? t('analytics.rangeAll') : `${range}d`}
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {loading ? (
        <Card>
          <p className="text-sm text-ink-muted">{t('auth.loading')}</p>
        </Card>
      ) : (bundle?.sessions.length ?? 0) === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title={t('analytics.emptyTitle')}
          description={t('analytics.emptyDesc')}
          action={
            <Link to="/live-workout">
              <Button variant="primary">{t('nav.liveWorkout')}</Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Top Trained Muscles Visual Anatomy Map (CR-003 v3.0) */}
          {topTrainedMuscles.length > 0 ? (
            <Card className="duovolt-hud-tile flex flex-col items-center gap-3 dv-animate-in">
              <h2 className="font-display text-base font-semibold text-ink">
                {t('anatomy.topTrainedTitle')}
              </h2>
              <MuscleAnatomyMap activeMuscles={topTrainedMuscles} compact />
            </Card>
          ) : null}

          {/* Exercise Progression Chart */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-ink">
                  {t('analytics.progressionTitle')}
                </h2>
                <p className="flex items-center gap-1 text-xs text-ink-muted">
                  <Info className="h-3.5 w-3.5 text-accent" />
                  {t('analytics.estimated1rmNote')}
                </p>
              </div>
              <select
                value={selectedExerciseKey}
                onChange={(e) => setSelectedExerciseKey(e.target.value)}
                className="rounded-control border border-border bg-surface-elevated px-3 py-1.5 text-sm text-ink"
              >
                {exerciseOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progressionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" />
                  <XAxis dataKey="session_date" stroke="rgb(var(--color-ink-muted))" fontSize={12} />
                  <YAxis stroke="rgb(var(--color-ink-muted))" fontSize={12} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="max_weight_kg"
                    name={t('analytics.maxWeight')}
                    stroke="rgb(var(--color-accent))"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="estimated_1rm_kg"
                    name={t('liveWorkout.estimated1rm')}
                    stroke="rgb(var(--color-success))"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Weekly / Monthly Volume Chart */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-ink">
                {t('analytics.volumeTitle')}
              </h2>
              <div className="flex gap-1.5">
                <Button
                  variant={granularity === 'weekly' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setGranularity('weekly')}
                >
                  {t('analytics.weekly')}
                </Button>
                <Button
                  variant={granularity === 'monthly' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setGranularity('monthly')}
                >
                  {t('analytics.monthly')}
                </Button>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" />
                  <XAxis dataKey="period" stroke="rgb(var(--color-ink-muted))" fontSize={12} />
                  <YAxis stroke="rgb(var(--color-ink-muted))" fontSize={12} />
                  <Tooltip />
                  <Bar
                    dataKey="volume_kg"
                    name={t('liveWorkout.totalVolume')}
                    fill="rgb(var(--color-accent))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Progressive Overload Suggestions (Editable Target Cap) */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                  <TrendingUp className="h-4 w-4 text-accent" />
                  {t('analytics.overload.title')}
                </h2>
                <p className="text-xs text-ink-muted">{t('analytics.overload.subtitle')}</p>
              </div>
              <label className="flex items-center gap-2 text-xs text-ink-muted">
                <span>{t('analytics.overload.targetRepCap')}</span>
                <input
                  type="number"
                  min={4}
                  max={15}
                  value={targetRepCap}
                  onChange={(e) => setTargetRepCap(Math.max(4, Math.min(15, Number(e.target.value) || 10)))}
                  className="w-16 rounded-control border border-border bg-surface-elevated px-2 py-1 text-center font-mono text-ink"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {overloadSuggestions.map((s) => (
                <div
                  key={s.exercise_key}
                  className="rounded-control border border-border bg-surface-elevated/60 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{s.exercise_name}</span>
                    <Badge
                      tone={
                        s.action === 'increase_weight'
                          ? 'success'
                          : s.action === 'review_technique'
                          ? 'warning'
                          : 'accent'
                      }
                    >
                      {s.action === 'increase_weight'
                        ? `+${s.suggested_weight_delta_kg} ${t('dashboard.kgUnit')}`
                        : t(`analytics.overload.action_${s.action}`)}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">{t(s.rule_key)}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* Personal Records Table */}
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
              <Trophy className="h-4 w-4 text-accent" />
              {t('analytics.prsTitle')}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-ink-muted">
                    <th className="py-2 text-start">{t('analytics.exerciseCol')}</th>
                    <th className="py-2 text-start">{t('analytics.maxWeight')}</th>
                    <th className="py-2 text-start">{t('analytics.bestReps')}</th>
                    <th className="py-2 text-start">{t('liveWorkout.estimated1rm')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(bundle?.personalRecords ?? []).map((pr) => (
                    <tr key={pr.id} className="border-b border-border/50">
                      <td className="py-2.5 font-medium text-ink">{pr.exercise_name_snapshot}</td>
                      <td className="py-2.5 font-mono text-ink">
                        {formatNumber(Number(pr.max_weight_kg))} {t('dashboard.kgUnit')}
                      </td>
                      <td className="py-2.5 font-mono text-ink">{formatNumber(pr.best_reps)}</td>
                      <td className="py-2.5 font-mono text-accent">
                        {pr.estimated_1rm_kg !== null
                          ? `${formatNumber(Number(pr.estimated_1rm_kg))} ${t('dashboard.kgUnit')}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
