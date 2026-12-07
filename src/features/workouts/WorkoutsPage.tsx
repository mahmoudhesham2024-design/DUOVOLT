import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Dumbbell,
  Library,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/app/providers/I18nProvider';
import { provisionInitialTemplate } from '@/services/profileService';
import {
  addExerciseToDay,
  createCustomExercise,
  createWorkoutSplit,
  deleteWorkoutSplit,
  duplicateWorkoutSplit,
  fetchCustomExercises,
  fetchSystemExercises,
  fetchUserSplits,
  removeDayExercise,
  setActiveSplit,
  swapDayExerciseOrder,
  updateDayExercise,
  updateSplitDay,
} from '@/services/workoutService';
import type {
  CustomExercise,
  ExerciseType,
  SystemExercise,
  WorkoutSplit,
} from '@/types/workout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { MuscleAnatomyMap } from '@/components/ui/MuscleAnatomyMap';

const DAY_KEYS = [
  'workouts.days.sun',
  'workouts.days.mon',
  'workouts.days.tue',
  'workouts.days.wed',
  'workouts.days.thu',
  'workouts.days.fri',
  'workouts.days.sat',
];

export const WorkoutsPage: React.FC = () => {
  const { t, language } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'splits' | 'library'>('splits');
  const [splits, setSplits] = useState<WorkoutSplit[]>([]);
  const [selectedSplitId, setSelectedSplitId] = useState<string | null>(null);
  const [systemExercises, setSystemExercises] = useState<SystemExercise[]>([]);
  const [customExercises, setCustomExercises] = useState<CustomExercise[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create split form
  const [newSplitName, setNewSplitName] = useState('');
  const [newSplitDesc, setNewSplitDesc] = useState('');

  // Library search & custom exercise form
  const [searchQuery, setSearchQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('all');
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('chest');
  const [customType, setCustomType] = useState<ExerciseType>('isolation');
  const [customEquipment, setCustomEquipment] = useState('dumbbell');

  // Add exercise to day picker
  const [addingDayId, setAddingDayId] = useState<string | null>(null);
  const [pickedExerciseKey, setPickedExerciseKey] = useState('');
  const [pickedSets, setPickedSets] = useState(3);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [userSplits, sysEx, custEx] = await Promise.all([
        fetchUserSplits(user.id),
        fetchSystemExercises(),
        fetchCustomExercises(user.id),
      ]);
      setSplits(userSplits);
      setSystemExercises(sysEx);
      setCustomExercises(custEx);
      setSelectedSplitId((prev) =>
        prev && userSplits.some((s) => s.id === prev) ? prev : userSplits[0]?.id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workouts');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedSplit = useMemo(
    () => splits.find((s) => s.id === selectedSplitId) ?? null,
    [splits, selectedSplitId]
  );

  const selectedSplitMuscles = useMemo(() => {
    if (!selectedSplit) return [];
    const set = new Set<string>();
    for (const d of selectedSplit.split_days) {
      for (const ex of d.day_exercises) {
        const mg = ex.exercise?.muscle_group ?? ex.custom_exercise?.muscle_group;
        if (mg) set.add(mg);
      }
    }
    return [...set];
  }, [selectedSplit]);

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return systemExercises.filter((ex) => {
      const matchesMuscle = muscleFilter === 'all' || ex.muscle_group === muscleFilter;
      const matchesText =
        !q ||
        ex.name_en.toLowerCase().includes(q) ||
        ex.name_ar.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);
      return matchesMuscle && matchesText;
    });
  }, [systemExercises, searchQuery, muscleFilter]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Dumbbell className="h-6 w-6" />}
          title={t('nav.workouts')}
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

  const handleProvisionStarter = async () => {
    setError(null);
    try {
      await provisionInitialTemplate();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Provision failed');
    }
  };

  const handleCreateSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSplitName.trim()) return;
    setError(null);
    try {
      const id = await createWorkoutSplit(user.id, newSplitName, newSplitDesc);
      setNewSplitName('');
      setNewSplitDesc('');
      await loadData();
      setSelectedSplitId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create split failed');
    }
  };

  const handleDuplicate = async (split: WorkoutSplit) => {
    setError(null);
    try {
      const id = await duplicateWorkoutSplit(user.id, split, t('workouts.copySuffix'));
      await loadData();
      setSelectedSplitId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duplicate failed');
    }
  };

  const handleDeleteSplit = async (split: WorkoutSplit) => {
    if (!window.confirm(t('workouts.confirmDeleteSplit'))) return;
    setError(null);
    try {
      await deleteWorkoutSplit(split.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleAddExercise = async (dayId: string, nextOrder: number) => {
    if (!selectedSplit || !pickedExerciseKey) return;
    setError(null);
    try {
      const [kind, id] = pickedExerciseKey.split(':');
      await addExerciseToDay(user.id, selectedSplit.id, {
        split_day_id: dayId,
        exercise_id: kind === 'sys' ? id : null,
        custom_exercise_id: kind === 'custom' ? id : null,
        prescribed_sets: pickedSets,
        sort_order: nextOrder,
      });
      setAddingDayId(null);
      setPickedExerciseKey('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Add exercise failed');
    }
  };

  const handleSwapOrder = async (
    dayExercises: WorkoutSplit['split_days'][number]['day_exercises'],
    idx: number,
    direction: -1 | 1
  ) => {
    if (!selectedSplit) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= dayExercises.length) return;
    const a = dayExercises[idx];
    const b = dayExercises[targetIdx];
    try {
      await swapDayExerciseOrder(
        user.id,
        selectedSplit.id,
        { id: a.id, sort_order: a.sort_order },
        { id: b.id, sort_order: b.sort_order }
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed');
    }
  };

  const handleCreateCustomExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    setError(null);
    try {
      await createCustomExercise(user.id, {
        name: customName,
        muscle_group: customMuscle,
        exercise_type: customType,
        equipment: customEquipment,
        movement_pattern: 'other',
        default_rest_seconds: 90,
      });
      setCustomName('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Custom exercise creation failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {t('nav.workouts')}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">{t('workouts.subtitle')}</p>
        </div>

        <div className="flex gap-2">
          <Button
            variant={tab === 'splits' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('splits')}
          >
            <Dumbbell className="h-4 w-4" />
            {t('workouts.splitsTab')}
          </Button>
          <Button
            variant={tab === 'library' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('library')}
          >
            <Library className="h-4 w-4" />
            {t('workouts.libraryTab')}
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-control border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {tab === 'splits' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Split List & Creation */}
          <div className="space-y-4 lg:col-span-4">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-ink">
                  {t('workouts.mySplits')}
                </h2>
                <Button variant="ghost" size="sm" onClick={() => void handleProvisionStarter()}>
                  <Sparkles className="h-4 w-4 text-accent" />
                  {t('workouts.starterBtn')}
                </Button>
              </div>

              {loading ? (
                <p className="text-xs text-ink-muted">{t('auth.loading')}</p>
              ) : splits.length === 0 ? (
                <p className="text-xs text-ink-muted">{t('workouts.noSplitsYet')}</p>
              ) : (
                <div className="space-y-2">
                  {splits.map((s) => (
                    <div
                      key={s.id}
                      className={`rounded-control border p-3 transition-colors ${
                        s.id === selectedSplitId
                          ? 'border-accent bg-accent/10'
                          : 'border-border bg-surface-elevated/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedSplitId(s.id)}
                        className="w-full text-start"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-semibold text-ink">
                            {s.name}
                          </span>
                          {s.is_active ? (
                            <Badge tone="accent">{t('themes.active')}</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          v{s.current_version}
                        </p>
                      </button>

                      <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                        {!s.is_active ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void setActiveSplit(user.id, s.id).then(loadData)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t('workouts.setActive')}
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDuplicate(s)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDeleteSplit(s)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Split Muscle Coverage Anatomy Map (CR-003 v3.0) */}
            {selectedSplit && selectedSplitMuscles.length > 0 ? (
              <Card className="duovolt-hud-tile flex flex-col items-center gap-2">
                <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {t('anatomy.splitCoverageTitle')}
                </h3>
                <MuscleAnatomyMap activeMuscles={selectedSplitMuscles} compact />
              </Card>
            ) : null}

            {/* New Split Form */}
            <Card>
              <form onSubmit={handleCreateSplit} className="space-y-3">
                <h3 className="font-display text-sm font-semibold text-ink">
                  {t('workouts.createNewSplit')}
                </h3>
                <input
                  type="text"
                  required
                  value={newSplitName}
                  onChange={(e) => setNewSplitName(e.target.value)}
                  placeholder={t('workouts.splitNamePlaceholder')}
                  className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
                <input
                  type="text"
                  value={newSplitDesc}
                  onChange={(e) => setNewSplitDesc(e.target.value)}
                  placeholder={t('workouts.splitDescPlaceholder')}
                  className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
                <Button type="submit" variant="primary" size="sm" className="w-full">
                  <Plus className="h-4 w-4" />
                  {t('workouts.createSplitAction')}
                </Button>
              </form>
            </Card>
          </div>

          {/* Weekly Schedule Editor */}
          <div className="space-y-4 lg:col-span-8">
            {selectedSplit ? (
              selectedSplit.split_days.map((day) => {
                const totalSets = day.day_exercises.reduce((sum, e) => sum + e.prescribed_sets, 0);
                return (
                  <Card key={day.id} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={day.is_rest_day ? 'neutral' : 'accent'}>
                          {t(DAY_KEYS[day.day_of_week] ?? DAY_KEYS[0])}
                        </Badge>
                        <h3 className="font-display text-base font-semibold text-ink">
                          {day.day_label}
                        </h3>
                        {!day.is_rest_day ? (
                          <span className="font-mono text-xs text-ink-muted">
                            ({day.day_exercises.length} {t('workouts.exercisesUnit')} · {totalSets}{' '}
                            {t('workouts.setsUnit')})
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void updateSplitDay(user.id, selectedSplit.id, day.id, {
                              is_rest_day: !day.is_rest_day,
                              day_label: !day.is_rest_day ? 'REST' : `D${day.day_of_week + 1}`,
                            }).then(loadData)
                          }
                        >
                          {day.is_rest_day
                            ? t('workouts.markTrainingDay')
                            : t('workouts.markRestDay')}
                        </Button>
                        {!day.is_rest_day ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() =>
                              navigate(`/live-workout?splitId=${selectedSplit.id}&dayId=${day.id}`)
                            }
                          >
                            <Play className="h-3.5 w-3.5" />
                            {t('workouts.startDay')}
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {!day.is_rest_day ? (
                      <div className="space-y-2">
                        {day.day_exercises.map((ex, idx) => {
                          const displayName = ex.exercise
                            ? language === 'ar'
                              ? ex.exercise.name_ar
                              : ex.exercise.name_en
                            : ex.custom_exercise?.name ?? 'Exercise';
                          return (
                            <div
                              key={ex.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-elevated/60 px-3 py-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-ink">
                                  {idx + 1}. {displayName}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  defaultValue={ex.prescribed_sets}
                                  aria-label={t('workouts.setsUnit')}
                                  onBlur={(e) => {
                                    const val = Math.max(1, Number(e.target.value) || 1);
                                    if (val !== ex.prescribed_sets) {
                                      void updateDayExercise(user.id, selectedSplit.id, ex.id, {
                                        prescribed_sets: val,
                                      }).then(loadData);
                                    }
                                  }}
                                  className="w-14 rounded-control border border-border bg-surface px-2 py-1 text-center font-mono text-xs text-ink"
                                />
                                <span className="text-xs text-ink-muted">
                                  {t('workouts.setsUnit')}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={idx === 0}
                                  onClick={() => void handleSwapOrder(day.day_exercises, idx, -1)}
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={idx === day.day_exercises.length - 1}
                                  onClick={() => void handleSwapOrder(day.day_exercises, idx, 1)}
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    void removeDayExercise(user.id, selectedSplit.id, ex.id).then(
                                      loadData
                                    )
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                                </Button>
                              </div>
                            </div>
                          );
                        })}

                        {addingDayId === day.id ? (
                          <div className="flex flex-wrap items-center gap-2 rounded-control border border-accent/40 bg-accent/5 p-3">
                            <select
                              value={pickedExerciseKey}
                              onChange={(e) => setPickedExerciseKey(e.target.value)}
                              className="min-w-[200px] flex-1 rounded-control border border-border bg-surface px-2 py-1.5 text-sm text-ink"
                            >
                              <option value="">{t('workouts.selectExercise')}</option>
                              {systemExercises.map((ex) => (
                                <option key={ex.id} value={`sys:${ex.id}`}>
                                  {language === 'ar' ? ex.name_ar : ex.name_en}
                                </option>
                              ))}
                              {customExercises.map((ex) => (
                                <option key={ex.id} value={`custom:${ex.id}`}>
                                  {ex.name} ({t('workouts.customBadge')})
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={pickedSets}
                              onChange={(e) => setPickedSets(Math.max(1, Number(e.target.value) || 1))}
                              className="w-16 rounded-control border border-border bg-surface px-2 py-1.5 text-center font-mono text-sm text-ink"
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() =>
                                void handleAddExercise(day.id, day.day_exercises.length + 1)
                              }
                            >
                              {t('workouts.addExercise')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setAddingDayId(null)}
                            >
                              {t('workouts.cancel')}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setAddingDayId(day.id)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {t('workouts.addExercise')}
                          </Button>
                        )}
                      </div>
                    ) : null}
                  </Card>
                );
              })
            ) : (
              <EmptyState
                icon={<Dumbbell className="h-6 w-6" />}
                title={t('workouts.noSplitsYet')}
                description={t('onboarding.description')}
                action={
                  <Button variant="primary" onClick={() => void handleProvisionStarter()}>
                    <Sparkles className="h-4 w-4" />
                    {t('onboarding.provisionButton')}
                  </Button>
                }
              />
            )}
          </div>
        </div>
      ) : (
        /* Exercise Library & Custom Exercises Tab */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="space-y-4 lg:col-span-4">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('workouts.createCustomExercise')}
            </h2>
            <form onSubmit={handleCreateCustomExercise} className="space-y-3">
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={t('workouts.exerciseNamePlaceholder')}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              />
              <select
                value={customMuscle}
                onChange={(e) => setCustomMuscle(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              >
                {['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'calves', 'core'].map(
                  (m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  )
                )}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={customType}
                  onChange={(e) => setCustomType(e.target.value as ExerciseType)}
                  className="rounded-control border border-border bg-surface-elevated px-2 py-2 text-sm text-ink"
                >
                  <option value="compound">Compound</option>
                  <option value="isolation">Isolation</option>
                </select>
                <select
                  value={customEquipment}
                  onChange={(e) => setCustomEquipment(e.target.value)}
                  className="rounded-control border border-border bg-surface-elevated px-2 py-2 text-sm text-ink"
                >
                  {['machine', 'cable', 'dumbbell', 'barbell', 'smith_machine', 'bodyweight', 'other'].map(
                    (eq) => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    )
                  )}
                </select>
              </div>
              <Button type="submit" variant="primary" size="sm" className="w-full">
                <Plus className="h-4 w-4" />
                {t('workouts.addCustomAction')}
              </Button>
            </form>

            {customExercises.length > 0 ? (
              <div className="space-y-2 border-t border-border pt-4">
                <h3 className="text-xs font-semibold text-ink-muted">
                  {t('workouts.myCustomExercises')}
                </h3>
                {customExercises.map((ce) => (
                  <div
                    key={ce.id}
                    className="flex items-center justify-between rounded-control border border-border bg-surface-elevated/60 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-ink">{ce.name}</span>
                    <Badge>{ce.muscle_group}</Badge>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>

          <Card className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap gap-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-ink-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('workouts.searchExercises')}
                  className="w-full rounded-control border border-border bg-surface-elevated py-2 pe-3 ps-9 text-sm text-ink"
                />
              </div>
              <select
                value={muscleFilter}
                onChange={(e) => setMuscleFilter(e.target.value)}
                className="rounded-control border border-border bg-surface-elevated px-3 py-2 text-sm text-ink"
              >
                <option value="all">{t('workouts.allMuscles')}</option>
                {['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'adductors', 'calves', 'core'].map(
                  (m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {filteredLibrary.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-control border border-border bg-surface-elevated/50 p-3"
                >
                  <p className="text-sm font-semibold text-ink">
                    {language === 'ar' ? ex.name_ar : ex.name_en}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone="accent">{ex.muscle_group}</Badge>
                    <Badge>{ex.equipment}</Badge>
                    <Badge>{ex.exercise_type}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
