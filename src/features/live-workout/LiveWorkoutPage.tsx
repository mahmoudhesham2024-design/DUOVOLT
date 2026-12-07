import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  History,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import { useRestTimer } from '@/hooks/useRestTimer';
import { RestTimerWidget } from '@/features/rest-timer/RestTimerWidget';
import {
  clearActiveWorkoutDraft,
  loadActiveWorkoutDraft,
  saveActiveWorkoutDraft,
} from '@/lib/liveWorkoutStorage';
import {
  calculateSessionVolume,
  countCompletedSets,
  formatDurationClock,
  formatPreviousPerformance,
  getLocalDateString,
} from '@/lib/workoutCalculations';
import {
  fetchPreviousPerformanceMap,
  fetchSystemExercises,
  fetchUserSplits,
  fetchWorkoutHistory,
  persistCompletedWorkout,
} from '@/services/workoutService';
import type {
  ActiveSessionExerciseDraft,
  ActiveWorkoutDraft,
  SystemExercise,
  WorkoutHistoryItem,
  WorkoutSplit,
  WorkoutSummary,
} from '@/types/workout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export const LiveWorkoutPage: React.FC = () => {
  const { t, language, formatNumber } = useI18n();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<'live' | 'history'>('live');
  const [splits, setSplits] = useState<WorkoutSplit[]>([]);
  const [library, setLibrary] = useState<SystemExercise[]>([]);
  const [history, setHistory] = useState<WorkoutHistoryItem[]>([]);
  const [draft, setDraft] = useState<ActiveWorkoutDraft | null>(null);
  const [recoveredBanner, setRecoveredBanner] = useState(false);
  const [summary, setSummary] = useState<WorkoutSummary | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addExerciseId, setAddExerciseId] = useState('');

  const restTimer = useRestTimer(90, t('brand.name'), t('restTimer.completedAlert'));

  // Load splits, library, history & check for unfinished autosaved session
  const loadInitial = useCallback(async () => {
    if (!user) return;
    try {
      const [userSplits, sysEx, past] = await Promise.all([
        fetchUserSplits(user.id),
        fetchSystemExercises(),
        fetchWorkoutHistory(user.id),
      ]);
      setSplits(userSplits);
      setLibrary(sysEx);
      setHistory(past);

      const saved = loadActiveWorkoutDraft(user.id);
      if (saved) {
        setDraft(saved);
        setRecoveredBanner(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize live workout');
    }
  }, [user]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  // Autosave draft to localStorage on every change (zero data loss on refresh)
  useEffect(() => {
    if (draft) {
      saveActiveWorkoutDraft(draft);
    }
  }, [draft]);

  // Elapsed workout timer tick
  useEffect(() => {
    if (!draft || draft.status !== 'in_progress') return;
    const id = window.setInterval(() => {
      setDraft((prev) => {
        if (!prev || prev.status !== 'in_progress') return prev;
        return {
          ...prev,
          elapsed_seconds: prev.elapsed_seconds + 1,
          last_tick_at: Date.now(),
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [draft?.status]);

  const startSessionFromDay = useCallback(
    async (split: WorkoutSplit, dayId: string) => {
      if (!user) return;
      const day = split.split_days.find((d) => d.id === dayId);
      if (!day) return;

      const prevMap = await fetchPreviousPerformanceMap(user.id);
      const exercises: ActiveSessionExerciseDraft[] = day.day_exercises.map((de, idx) => {
        const key = de.exercise_id ?? de.custom_exercise_id ?? '';
        const name = de.exercise
          ? language === 'ar'
            ? de.exercise.name_ar
            : de.exercise.name_en
          : de.custom_exercise?.name ?? 'Exercise';
        return {
          id: crypto.randomUUID(),
          exercise_id: de.exercise_id,
          custom_exercise_id: de.custom_exercise_id,
          exercise_name_snapshot: name,
          prescribed_sets_snapshot: de.prescribed_sets,
          rest_seconds: de.rest_seconds ?? de.exercise?.default_rest_seconds ?? 90,
          is_skipped: false,
          sort_order: idx + 1,
          notes: de.notes ?? '',
          previous: key ? prevMap[key] ?? null : null,
          sets: Array.from({ length: de.prescribed_sets }, (_, sIdx) => ({
            id: crypto.randomUUID(),
            set_number: sIdx + 1,
            weight_kg: de.target_weight_kg,
            reps: de.target_reps_min,
            is_completed: false,
            completed_at: null,
          })),
        };
      });

      const nextDraft: ActiveWorkoutDraft = {
        session_id: crypto.randomUUID(),
        user_id: user.id,
        split_id: split.id,
        split_version: split.current_version,
        split_day_id: day.id,
        title: `${split.name} — ${day.day_label}`,
        session_date: getLocalDateString(),
        status: 'in_progress',
        started_at: new Date().toISOString(),
        elapsed_seconds: 0,
        last_tick_at: Date.now(),
        notes: '',
        exercises,
      };
      setSummary(null);
      setRecoveredBanner(false);
      setDraft(nextDraft);
    },
    [user, language]
  );

  // Auto-start if navigated from WorkoutsPage with ?splitId=...&dayId=...
  useEffect(() => {
    const splitId = searchParams.get('splitId');
    const dayId = searchParams.get('dayId');
    if (splitId && dayId && splits.length > 0 && !draft) {
      const target = splits.find((s) => s.id === splitId);
      if (target) {
        void startSessionFromDay(target, dayId);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, splits, draft, startSessionFromDay, setSearchParams]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Flame className="h-6 w-6" />}
          title={t('nav.liveWorkout')}
          description={t('workouts.signInRequired')}
          action={
            <Link to="/auth/login">
              <Button variant="primary">{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const updateSetField = (
    exId: string,
    setId: string,
    field: 'weight_kg' | 'reps',
    rawValue: string
  ) => {
    const parsed = rawValue === '' ? null : Math.max(0, Number(rawValue));
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id !== exId
            ? ex
            : {
                ...ex,
                sets: ex.sets.map((s) =>
                  s.id !== setId
                    ? s
                    : { ...s, [field]: Number.isNaN(parsed) ? null : parsed }
                ),
              }
        ),
      };
    });
  };

  const toggleSetCompleted = (exId: string, setId: string, exerciseRestSeconds: number) => {
    // Evaluate current completion state BEFORE setDraft (AUD-017 React 18 batching fix)
    const currentSet = draft?.exercises
      .find((ex) => ex.id === exId)
      ?.sets.find((s) => s.id === setId);
    const transitioningToCompleted = Boolean(currentSet && !currentSet.is_completed);

    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id !== exId
            ? ex
            : {
                ...ex,
                sets: ex.sets.map((s) => {
                  if (s.id !== setId) return s;
                  const next = !s.is_completed;
                  return {
                    ...s,
                    is_completed: next,
                    completed_at: next ? new Date().toISOString() : null,
                  };
                }),
              }
        ),
      };
    });

    if (transitioningToCompleted) {
      restTimer.start(exerciseRestSeconds);
    }
  };

  const addSetToExercise = (exId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id !== exId
            ? ex
            : {
                ...ex,
                sets: [
                  ...ex.sets,
                  {
                    id: crypto.randomUUID(),
                    set_number: ex.sets.length + 1,
                    weight_kg: ex.sets[ex.sets.length - 1]?.weight_kg ?? null,
                    reps: ex.sets[ex.sets.length - 1]?.reps ?? null,
                    is_completed: false,
                    completed_at: null,
                  },
                ],
              }
        ),
      };
    });
  };

  const toggleSkipExercise = (exId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id === exId ? { ...ex, is_skipped: !ex.is_skipped } : ex
        ),
      };
    });
  };

  const addMidSessionExercise = () => {
    const found = library.find((e) => e.id === addExerciseId);
    if (!found || !draft) return;
    const newEx: ActiveSessionExerciseDraft = {
      id: crypto.randomUUID(),
      exercise_id: found.id,
      custom_exercise_id: null,
      exercise_name_snapshot: language === 'ar' ? found.name_ar : found.name_en,
      prescribed_sets_snapshot: 2,
      rest_seconds: found.default_rest_seconds,
      is_skipped: false,
      sort_order: draft.exercises.length + 1,
      notes: '',
      previous: null,
      sets: [1, 2].map((num) => ({
        id: crypto.randomUUID(),
        set_number: num,
        weight_kg: null,
        reps: null,
        is_completed: false,
        completed_at: null,
      })),
    };
    setDraft({ ...draft, exercises: [...draft.exercises, newEx] });
    setAddExerciseId('');
  };

  const handleFinishWorkout = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const result = await persistCompletedWorkout(draft);
      clearActiveWorkoutDraft(user.id);
      setDraft(null);
      setRecoveredBanner(false);
      setSummary(result);
      const past = await fetchWorkoutHistory(user.id);
      setHistory(past);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save workout');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelWorkout = () => {
    if (!draft) return;
    if (!window.confirm(t('liveWorkout.confirmCancel'))) return;
    clearActiveWorkoutDraft(user.id);
    setDraft(null);
    setRecoveredBanner(false);
  };

  const activeSplit = splits.find((s) => s.is_active) ?? splits[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {t('nav.liveWorkout')}
          </h1>
        </div>
        <div className="flex gap-2">
          <Button
            variant={tab === 'live' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('live')}
          >
            <Flame className="h-4 w-4" />
            {t('liveWorkout.activeTab')}
          </Button>
          <Button
            variant={tab === 'history' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('history')}
          >
            <History className="h-4 w-4" />
            {t('liveWorkout.historyTab')}
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {tab === 'history' ? (
        history.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" />}
            title={t('liveWorkout.noHistoryTitle')}
            description={t('liveWorkout.noHistoryDesc')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {history.map((item) => (
              <Card key={item.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-ink">{item.title}</h2>
                  <Badge tone="success">{item.session_date}</Badge>
                </div>
                <div className="flex flex-wrap gap-4 font-mono text-xs text-ink-muted">
                  <span>{formatDurationClock(item.duration_seconds)}</span>
                  <span>
                    {formatNumber(item.total_volume)} {t('dashboard.kgUnit')}
                  </span>
                  <span>
                    {item.completed_sets} {t('workouts.setsUnit')}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : summary ? (
        /* Post-Workout Summary Card */
        <Card elevated className="mx-auto max-w-2xl space-y-5 border-success/40 dv-celebrate">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-8 w-8 text-success" />
            <div>
              <h2 className="font-display text-xl font-bold text-ink">
                {t('liveWorkout.summaryTitle')}
              </h2>
              <p className="text-sm text-ink-muted">{summary.title}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-control border border-border bg-surface p-3 text-center">
              <p className="text-xs text-ink-muted">{t('liveWorkout.duration')}</p>
              <p className="mt-1 font-mono text-lg font-bold text-ink">
                {formatDurationClock(summary.duration_seconds)}
              </p>
            </div>
            <div className="rounded-control border border-border bg-surface p-3 text-center">
              <p className="text-xs text-ink-muted">{t('liveWorkout.completedSets')}</p>
              <p className="mt-1 font-mono text-lg font-bold text-ink">
                {formatNumber(summary.completed_sets)}
              </p>
            </div>
            <div className="rounded-control border border-border bg-surface p-3 text-center">
              <p className="text-xs text-ink-muted">{t('liveWorkout.totalVolume')}</p>
              <p className="mt-1 font-mono text-lg font-bold text-ink">
                {formatNumber(summary.total_volume)} {t('dashboard.kgUnit')}
              </p>
            </div>
          </div>

          {summary.new_prs.length > 0 ? (
            <div className="space-y-2 rounded-control border border-accent/40 bg-accent/10 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-accent">
                <Trophy className="h-4 w-4" />
                {t('liveWorkout.newPrsTitle')}
              </p>
              {summary.new_prs.map((pr, idx) => (
                <p key={idx} className="text-xs text-ink">
                  {pr.exercise_name}: {pr.weight_kg} {t('dashboard.kgUnit')} × {pr.reps}
                  {pr.estimated_1rm !== null
                    ? ` (${t('liveWorkout.estimated1rm')}: ${pr.estimated_1rm} ${t('dashboard.kgUnit')})`
                    : ''}
                </p>
              ))}
            </div>
          ) : null}

          <Button variant="primary" onClick={() => setSummary(null)}>
            {t('liveWorkout.done')}
          </Button>
        </Card>
      ) : !draft ? (
        /* Start Workout Launcher + Standalone Rest Timer */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {activeSplit ? (
              <Card className="space-y-4">
                <h2 className="font-display text-lg font-semibold text-ink">
                  {t('liveWorkout.chooseDayTitle')} — {activeSplit.name}
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {activeSplit.split_days
                    .filter((d) => !d.is_rest_day)
                    .map((day) => (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => void startSessionFromDay(activeSplit, day.id)}
                        className="flex items-center justify-between rounded-control border border-border bg-surface-elevated p-4 text-start transition-colors hover:border-accent"
                      >
                        <div>
                          <p className="font-display text-base font-semibold text-ink">
                            {day.day_label}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {day.day_exercises.length} {t('workouts.exercisesUnit')}
                          </p>
                        </div>
                        <Play className="h-5 w-5 text-accent" />
                      </button>
                    ))}
                </div>
              </Card>
            ) : (
              <EmptyState
                icon={<Dumbbell className="h-6 w-6" />}
                title={t('workouts.noSplitsYet')}
                description={t('dashboard.emptySplitDescription')}
                action={
                  <Link to="/workouts">
                    <Button variant="primary">{t('dashboard.createSplitCta')}</Button>
                  </Link>
                }
              />
            )}
          </div>
          <div className="lg:col-span-4">
            <RestTimerWidget timer={restTimer} />
          </div>
        </div>
      ) : (
        /* Active Live Workout Interface */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {recoveredBanner ? (
              <div className="flex items-center gap-2 rounded-control border border-accent/40 bg-accent/10 p-3 text-xs text-accent">
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>{t('liveWorkout.recoveredNotice')}</span>
              </div>
            ) : null}

            {/* Live Control Bar */}
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">{draft.title}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-xs text-ink-muted">
                  <span className="flex items-center gap-1 text-accent">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDurationClock(draft.elapsed_seconds)}
                  </span>
                  <span>
                    {countCompletedSets(draft.exercises)} {t('workouts.setsUnit')}
                  </span>
                  <span>
                    {formatNumber(calculateSessionVolume(draft.exercises))} {t('dashboard.kgUnit')}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      status: draft.status === 'in_progress' ? 'paused' : 'in_progress',
                    })
                  }
                >
                  {draft.status === 'in_progress' ? (
                    <>
                      <Pause className="h-4 w-4" />
                      {t('restTimer.pause')}
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      {t('restTimer.resume')}
                    </>
                  )}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleFinishWorkout()}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? t('auth.loading') : t('liveWorkout.finish')}
                </Button>
                <Button variant="ghost" size="sm" onClick={handleCancelWorkout}>
                  <XCircle className="h-4 w-4 text-danger" />
                </Button>
              </div>
            </Card>

            {/* Exercise Cards */}
            {draft.exercises.map((ex, idx) => {
              const prevText = formatPreviousPerformance(ex.previous, language);
              return (
                <Card
                  key={ex.id}
                  className={`space-y-3 ${ex.is_skipped ? 'opacity-50' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-ink">
                        {idx + 1}. {ex.exercise_name_snapshot}
                      </h3>
                      {prevText ? (
                        <p className="mt-0.5 font-mono text-xs text-accent">{prevText}</p>
                      ) : null}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleSkipExercise(ex.id)}
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      {ex.is_skipped ? t('liveWorkout.unskip') : t('liveWorkout.skip')}
                    </Button>
                  </div>

                  {!ex.is_skipped ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-12 gap-2 px-1 text-[11px] font-medium text-ink-muted">
                        <span className="col-span-2">{t('liveWorkout.setCol')}</span>
                        <span className="col-span-4">{t('liveWorkout.weightCol')}</span>
                        <span className="col-span-4">{t('liveWorkout.repsCol')}</span>
                        <span className="col-span-2 text-center">{t('liveWorkout.doneCol')}</span>
                      </div>

                      {ex.sets.map((s) => (
                        <div
                          key={s.id}
                          className={`grid grid-cols-12 items-center gap-2 rounded-control border p-2 ${
                            s.is_completed
                              ? 'border-success/40 bg-success/10'
                              : 'border-border bg-surface-elevated/50'
                          }`}
                        >
                          <span className="col-span-2 font-mono text-xs font-semibold text-ink">
                            #{s.set_number}
                          </span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            value={s.weight_kg ?? ''}
                            onChange={(e) =>
                              updateSetField(ex.id, s.id, 'weight_kg', e.target.value)
                            }
                            placeholder="0"
                            className="col-span-4 rounded-control border border-border bg-surface px-2 py-1.5 font-mono text-sm text-ink"
                          />
                          <input
                            type="number"
                            min={0}
                            value={s.reps ?? ''}
                            onChange={(e) => updateSetField(ex.id, s.id, 'reps', e.target.value)}
                            placeholder="0"
                            className="col-span-4 rounded-control border border-border bg-surface px-2 py-1.5 font-mono text-sm text-ink"
                          />
                          <div className="col-span-2 flex justify-center">
                            <button
                              type="button"
                              onClick={() => toggleSetCompleted(ex.id, s.id, ex.rest_seconds)}
                              aria-label={t('liveWorkout.doneCol')}
                              className={`flex h-8 w-8 items-center justify-center rounded-control border transition-colors ${
                                s.is_completed
                                  ? 'border-success bg-success text-white'
                                  : 'border-border bg-surface text-ink-muted hover:border-accent'
                              }`}
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => addSetToExercise(ex.id)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {t('liveWorkout.addSet')}
                      </Button>
                    </div>
                  ) : null}
                </Card>
              );
            })}

            {/* Add Exercise Mid-Session */}
            <Card className="flex flex-wrap items-center gap-2">
              <select
                value={addExerciseId}
                onChange={(e) => setAddExerciseId(e.target.value)}
                className="min-w-[200px] flex-1 rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              >
                <option value="">{t('liveWorkout.addMidSession')}</option>
                {library.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {language === 'ar' ? ex.name_ar : ex.name_en}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                disabled={!addExerciseId}
                onClick={addMidSessionExercise}
              >
                <Plus className="h-4 w-4" />
                {t('workouts.addExercise')}
              </Button>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <div className="sticky top-20">
              <RestTimerWidget timer={restTimer} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
