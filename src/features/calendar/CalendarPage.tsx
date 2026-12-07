import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flame,
  Info,
  Percent,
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
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

const WEEKDAY_KEYS = [
  'calendar.shortDays.sun',
  'calendar.shortDays.mon',
  'calendar.shortDays.tue',
  'calendar.shortDays.wed',
  'calendar.shortDays.thu',
  'calendar.shortDays.fri',
  'calendar.shortDays.sat',
];

export const CalendarPage: React.FC = () => {
  const { t, formatNumber } = useI18n();
  const { user } = useAuth();

  const today = useMemo(() => getLocalDateString(), []);
  const [bundle, setBundle] = useState<ConsistencyDataBundle | null>(null);
  const [viewMode, setViewMode] = useState<'monthly' | 'weekly'>('monthly');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchConsistencyBundle(user.id)
      .then(setBundle)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load calendar'));
  }, [user]);

  const completedDates = useMemo(
    () => (bundle?.sessions ?? []).map((s) => s.session_date),
    [bundle]
  );
  const completedSet = useMemo(() => new Set(completedDates), [completedDates]);
  const restSet = useMemo(() => new Set(bundle?.restDayOfWeeks ?? []), [bundle]);

  const activeStreak = useMemo(
    () => calculateRestAwareStreak(completedDates, bundle?.restDayOfWeeks ?? [], today),
    [completedDates, bundle, today]
  );

  const attendance30d = useMemo(
    () => calculateAttendancePercentage(completedDates, bundle?.restDayOfWeeks ?? [], 30, today),
    [completedDates, bundle, today]
  );

  const recoveryIndicators = useMemo(
    () =>
      evaluateCautiousRecoveryIndicators(
        bundle?.sessions ?? [],
        bundle?.restDayOfWeeks ?? [],
        today
      ),
    [bundle, today]
  );

  const calendarCells = useMemo(() => {
    if (viewMode === 'weekly') {
      const start = new Date(cursorDate);
      start.setDate(start.getDate() - start.getDay());
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return getLocalDateString(d);
      });
    }

    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leadingBlanks = firstDay.getDay();

    const cells: Array<string | null> = Array.from({ length: leadingBlanks }, () => null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(
        `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      );
    }
    return cells;
  }, [cursorDate, viewMode]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title={t('nav.calendar')}
          description={t('calendar.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const shiftPeriod = (delta: number) => {
    const next = new Date(cursorDate);
    if (viewMode === 'weekly') next.setDate(next.getDate() + delta * 7);
    else next.setMonth(next.getMonth() + delta);
    setCursorDate(next);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {t('nav.calendar')}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">{t('calendar.subtitle')}</p>
        </div>

        <div className="flex gap-1.5">
          <Button
            variant={viewMode === 'weekly' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('weekly')}
          >
            {t('analytics.weekly')}
          </Button>
          <Button
            variant={viewMode === 'monthly' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('monthly')}
          >
            {t('analytics.monthly')}
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {/* Consistency KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted">{t('dashboard.kpiStreak')}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-accent">
              {formatNumber(activeStreak)} {t('dashboard.daysUnit')}
            </p>
          </div>
          <Flame className="h-6 w-6 text-accent" />
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted">{t('calendar.attendance30d')}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-ink">
              {formatNumber(attendance30d)}%
            </p>
          </div>
          <Percent className="h-6 w-6 text-accent" />
        </Card>
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-muted">{t('dashboard.kpiWorkouts')}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-ink">
              {formatNumber(bundle?.sessions.length ?? 0)}
            </p>
          </div>
          <Activity className="h-6 w-6 text-accent" />
        </Card>
      </div>

      {/* Calendar Grid */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={() => shiftPeriod(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h2 className="font-display text-base font-semibold text-ink">
            {cursorDate.getFullYear()}-{String(cursorDate.getMonth() + 1).padStart(2, '0')}
          </h2>
          <Button variant="ghost" size="sm" onClick={() => shiftPeriod(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-ink-muted">
          {WEEKDAY_KEYS.map((k) => (
            <div key={k} className="truncate py-1">
              {t(k)}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {calendarCells.map((dateStr, idx) => {
            if (!dateStr) return <div key={`blank-${idx}`} />;
            const [y, m, d] = dateStr.split('-').map(Number);
            const dow = new Date(y, m - 1, d).getDay();
            const isCompleted = completedSet.has(dateStr);
            const isRest = restSet.has(dow);
            const isPast = dateStr < today;
            const isToday = dateStr === today;

            let toneClass = 'border-border bg-surface-elevated/40 text-ink';
            if (isCompleted) toneClass = 'border-success/50 bg-success/15 text-success font-semibold';
            else if (isRest) toneClass = 'border-border bg-surface text-ink-muted';
            else if (isPast) toneClass = 'border-warning/40 bg-warning/10 text-warning';

            return (
              <div
                key={dateStr}
                className={`flex min-h-[56px] flex-col items-center justify-center rounded-control border p-1.5 text-xs ${toneClass} ${
                  isToday ? 'ring-2 ring-accent' : ''
                }`}
              >
                <span className="font-mono">{d}</span>
                <span className="mt-0.5 text-[10px]">
                  {isCompleted
                    ? t('calendar.statusDone')
                    : isRest
                    ? t('calendar.statusRest')
                    : isPast
                    ? t('calendar.statusMissed')
                    : t('calendar.statusScheduled')}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Cautious Training Load & Recovery Overview (Non-Diagnostic) */}
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              {t('recovery.title')}
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted">
              <Info className="h-3.5 w-3.5 shrink-0 text-accent" />
              {t('recovery.disclaimer')}
            </p>
          </div>
        </div>

        {recoveryIndicators.length === 0 ? (
          <Badge tone="success">{t('recovery.balancedStatus')}</Badge>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {recoveryIndicators.map((ind) => (
              <div
                key={ind.key}
                className="flex items-start gap-2.5 rounded-control border border-warning/40 bg-warning/10 p-3"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {t(ind.titleKey)} ({ind.metricValue}
                    {ind.key === 'volume_spike' ? '%' : ''})
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">{t(ind.descKey)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
