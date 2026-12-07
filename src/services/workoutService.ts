import { supabase } from '@/lib/supabase';
import {
  calculateEstimated1RM,
  calculateSessionVolume,
  countCompletedSets,
} from '@/lib/workoutCalculations';
import type {
  ActiveWorkoutDraft,
  CustomExercise,
  DayExercise,
  ExerciseType,
  PreviousPerformance,
  SplitDay,
  SystemExercise,
  WorkoutHistoryItem,
  WorkoutSplit,
  WorkoutSummary,
} from '@/types/workout';

function getClient() {
  if (!supabase) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  return supabase;
}

export async function fetchSystemExercises(): Promise<SystemExercise[]> {
  const client = getClient();
  const { data, error } = await client
    .from('exercises')
    .select('*')
    .order('name_en', { ascending: true });
  if (error) throw error;
  return (data ?? []) as SystemExercise[];
}

export async function fetchCustomExercises(userId: string): Promise<CustomExercise[]> {
  const client = getClient();
  const { data, error } = await client
    .from('custom_exercises')
    .select('*')
    .eq('user_id', userId)
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []) as CustomExercise[];
}

export async function createCustomExercise(
  userId: string,
  payload: {
    name: string;
    muscle_group: string;
    exercise_type: ExerciseType;
    equipment: string;
    movement_pattern: string;
    default_rest_seconds: number;
    notes?: string;
  }
): Promise<CustomExercise> {
  const client = getClient();
  const { data, error } = await client
    .from('custom_exercises')
    .insert({
      user_id: userId,
      name: payload.name.trim(),
      muscle_group: payload.muscle_group,
      exercise_type: payload.exercise_type,
      equipment: payload.equipment,
      movement_pattern: payload.movement_pattern,
      default_rest_seconds: payload.default_rest_seconds,
      notes: payload.notes?.trim() || null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as CustomExercise;
}

export async function fetchUserSplits(userId: string): Promise<WorkoutSplit[]> {
  const client = getClient();
  const { data, error } = await client
    .from('workout_splits')
    .select(
      `
      id, user_id, name, description, is_active, current_version, source_template_key,
      split_days (
        id, split_id, day_of_week, day_label, is_rest_day, sort_order,
        day_exercises (
          id, split_day_id, exercise_id, custom_exercise_id, prescribed_sets,
          target_reps_min, target_reps_max, target_weight_kg, rest_seconds, notes, sort_order,
          exercise:exercises (*),
          custom_exercise:custom_exercises (*)
        )
      )
    `
    )
    .eq('user_id', userId)
    .order('is_active', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  const splits = (data ?? []) as unknown as WorkoutSplit[];
  return splits.map((s) => ({
    ...s,
    split_days: [...(s.split_days ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((d) => ({
        ...d,
        day_exercises: [...(d.day_exercises ?? [])].sort((a, b) => a.sort_order - b.sort_order),
      })),
  }));
}

export async function createWorkoutSplit(
  userId: string,
  name: string,
  description: string
): Promise<string> {
  const client = getClient();
  const { data: split, error } = await client
    .from('workout_splits')
    .insert({
      user_id: userId,
      name: name.trim(),
      description: description.trim() || null,
      is_active: false,
      current_version: 1,
    })
    .select('id')
    .single();

  if (error || !split) throw error ?? new Error('Split creation failed');

  const defaultDays = Array.from({ length: 7 }, (_, idx) => ({
    user_id: userId,
    split_id: split.id,
    day_of_week: idx,
    day_label: idx === 3 || idx === 6 ? 'REST' : `D${idx + 1}`,
    is_rest_day: idx === 3 || idx === 6,
    sort_order: idx,
  }));

  const { error: daysErr } = await client.from('split_days').insert(defaultDays);
  if (daysErr) throw daysErr;

  await recordSplitVersionSnapshot(userId, split.id, 1);
  return split.id;
}

export async function setActiveSplit(userId: string, splitId: string): Promise<void> {
  const client = getClient();
  // Deactivate current active split first to satisfy partial unique index (AUD-015)
  const { error: clearErr } = await client
    .from('workout_splits')
    .update({ is_active: false })
    .eq('user_id', userId)
    .eq('is_active', true);
  if (clearErr) throw clearErr;

  const { error: setErr } = await client
    .from('workout_splits')
    .update({ is_active: true })
    .eq('id', splitId)
    .eq('user_id', userId);
  if (setErr) throw setErr;
}

export async function duplicateWorkoutSplit(
  userId: string,
  source: WorkoutSplit,
  copySuffix: string
): Promise<string> {
  const client = getClient();
  const { data: created, error } = await client
    .from('workout_splits')
    .insert({
      user_id: userId,
      name: `${source.name} (${copySuffix})`,
      description: source.description,
      is_active: false,
      current_version: 1,
    })
    .select('id')
    .single();

  if (error || !created) throw error ?? new Error('Duplicate failed');

  for (const day of source.split_days) {
    const { data: newDay, error: dErr } = await client
      .from('split_days')
      .insert({
        user_id: userId,
        split_id: created.id,
        day_of_week: day.day_of_week,
        day_label: day.day_label,
        is_rest_day: day.is_rest_day,
        sort_order: day.sort_order,
      })
      .select('id')
      .single();

    if (dErr || !newDay) throw dErr ?? new Error('Day clone failed');

    if (day.day_exercises.length > 0) {
      const clonedEx = day.day_exercises.map((ex) => ({
        user_id: userId,
        split_day_id: newDay.id,
        exercise_id: ex.exercise_id,
        custom_exercise_id: ex.custom_exercise_id,
        prescribed_sets: ex.prescribed_sets,
        target_reps_min: ex.target_reps_min,
        target_reps_max: ex.target_reps_max,
        target_weight_kg: ex.target_weight_kg,
        rest_seconds: ex.rest_seconds,
        notes: ex.notes,
        sort_order: ex.sort_order,
      }));
      const { error: exErr } = await client.from('day_exercises').insert(clonedEx);
      if (exErr) throw exErr;
    }
  }

  await recordSplitVersionSnapshot(userId, created.id, 1);
  return created.id;
}

export async function deleteWorkoutSplit(splitId: string): Promise<void> {
  const client = getClient();
  const { error } = await client.from('workout_splits').delete().eq('id', splitId);
  if (error) throw error;
}

export async function recordSplitVersionSnapshot(
  userId: string,
  splitId: string,
  versionNumber: number
): Promise<void> {
  const client = getClient();
  const { data: days } = await client
    .from('split_days')
    .select('day_of_week, day_label, is_rest_day, sort_order, day_exercises (exercise_id, custom_exercise_id, prescribed_sets, target_reps_min, target_reps_max, target_weight_kg, rest_seconds, sort_order)')
    .eq('split_id', splitId)
    .order('sort_order', { ascending: true });

  const { error: snapErr } = await client.from('split_versions').upsert(
    {
      user_id: userId,
      split_id: splitId,
      version_number: versionNumber,
      snapshot_json: {
        version: versionNumber,
        captured_at: new Date().toISOString(),
        days: days ?? [],
      },
    },
    { onConflict: 'split_id,version_number' }
  );
  if (snapErr) throw snapErr;
}

async function bumpSplitVersion(userId: string, splitId: string): Promise<void> {
  const client = getClient();
  const { data, error: selErr } = await client
    .from('workout_splits')
    .select('current_version')
    .eq('id', splitId)
    .single();
  if (selErr) throw selErr;
  const nextVersion = ((data?.current_version as number | undefined) ?? 1) + 1;
  const { error: updErr } = await client
    .from('workout_splits')
    .update({ current_version: nextVersion })
    .eq('id', splitId)
    .eq('user_id', userId);
  if (updErr) throw updErr;
  await recordSplitVersionSnapshot(userId, splitId, nextVersion);
}

export async function swapDayExerciseOrder(
  userId: string,
  splitId: string,
  first: { id: string; sort_order: number },
  second: { id: string; sort_order: number }
): Promise<void> {
  const client = getClient();
  const { error: e1 } = await client
    .from('day_exercises')
    .update({ sort_order: second.sort_order })
    .eq('id', first.id);
  if (e1) throw e1;
  const { error: e2 } = await client
    .from('day_exercises')
    .update({ sort_order: first.sort_order })
    .eq('id', second.id);
  if (e2) throw e2;
  // Bump version once after both order updates succeed (AUD-020)
  await bumpSplitVersion(userId, splitId);
}

export async function updateSplitDay(
  userId: string,
  splitId: string,
  dayId: string,
  updates: Partial<Pick<SplitDay, 'day_label' | 'is_rest_day'>>
): Promise<void> {
  const client = getClient();
  const { error } = await client.from('split_days').update(updates).eq('id', dayId);
  if (error) throw error;
  await bumpSplitVersion(userId, splitId);
}

export async function addExerciseToDay(
  userId: string,
  splitId: string,
  payload: {
    split_day_id: string;
    exercise_id?: string | null;
    custom_exercise_id?: string | null;
    prescribed_sets: number;
    sort_order: number;
  }
): Promise<void> {
  const client = getClient();
  const { error } = await client.from('day_exercises').insert({
    user_id: userId,
    split_day_id: payload.split_day_id,
    exercise_id: payload.exercise_id ?? null,
    custom_exercise_id: payload.custom_exercise_id ?? null,
    prescribed_sets: Math.max(1, payload.prescribed_sets),
    sort_order: payload.sort_order,
  });
  if (error) throw error;
  await bumpSplitVersion(userId, splitId);
}

export async function updateDayExercise(
  userId: string,
  splitId: string,
  dayExerciseId: string,
  updates: Partial<
    Pick<
      DayExercise,
      | 'prescribed_sets'
      | 'target_reps_min'
      | 'target_reps_max'
      | 'target_weight_kg'
      | 'rest_seconds'
      | 'notes'
      | 'sort_order'
    >
  >
): Promise<void> {
  const client = getClient();
  const { error } = await client.from('day_exercises').update(updates).eq('id', dayExerciseId);
  if (error) throw error;
  await bumpSplitVersion(userId, splitId);
}

export async function removeDayExercise(
  userId: string,
  splitId: string,
  dayExerciseId: string
): Promise<void> {
  const client = getClient();
  const { error } = await client.from('day_exercises').delete().eq('id', dayExerciseId);
  if (error) throw error;
  await bumpSplitVersion(userId, splitId);
}

export async function fetchPreviousPerformanceMap(
  userId: string
): Promise<Record<string, PreviousPerformance>> {
  const client = getClient();
  const { data, error } = await client
    .from('workout_sessions')
    .select(
      `
      session_date,
      workout_session_exercises (
        exercise_id, custom_exercise_id,
        exercise_sets (weight_kg, reps, is_completed)
      )
    `
    )
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('session_date', { ascending: false })
    .limit(20);

  if (error || !data) return {};

  const map: Record<string, PreviousPerformance> = {};
  for (const session of data as Array<{
    session_date: string;
    workout_session_exercises: Array<{
      exercise_id: string | null;
      custom_exercise_id: string | null;
      exercise_sets: Array<{ weight_kg: number | null; reps: number | null; is_completed: boolean }>;
    }>;
  }>) {
    for (const ex of session.workout_session_exercises ?? []) {
      const key = ex.exercise_id ?? ex.custom_exercise_id;
      if (!key || map[key]) continue;
      const bestSet = (ex.exercise_sets ?? [])
        .filter((s) => s.is_completed && s.weight_kg !== null && s.reps !== null && s.reps > 0)
        .sort((a, b) => (b.weight_kg ?? 0) - (a.weight_kg ?? 0))[0];
      if (bestSet && bestSet.weight_kg !== null && bestSet.reps !== null) {
        map[key] = {
          weight_kg: bestSet.weight_kg,
          reps: bestSet.reps,
          session_date: session.session_date,
        };
      }
    }
  }
  return map;
}

export async function persistCompletedWorkout(draft: ActiveWorkoutDraft): Promise<WorkoutSummary> {
  const client = getClient();
  const totalVolume = calculateSessionVolume(draft.exercises);
  const completedSets = countCompletedSets(draft.exercises);

  const { data: sessionRow, error: sErr } = await client
    .from('workout_sessions')
    .insert({
      user_id: draft.user_id,
      split_id: draft.split_id,
      split_version: draft.split_version,
      split_day_id: draft.split_day_id,
      title: draft.title,
      session_date: draft.session_date,
      status: 'completed',
      started_at: draft.started_at,
      ended_at: new Date().toISOString(),
      duration_seconds: draft.elapsed_seconds,
      total_volume: totalVolume,
      notes: draft.notes.trim() || null,
    })
    .select('id')
    .single();

  if (sErr || !sessionRow) throw sErr ?? new Error('Failed to save workout session');

  const newPrs: WorkoutSummary['new_prs'] = [];

  for (const ex of draft.exercises) {
    const { data: exRow, error: exErr } = await client
      .from('workout_session_exercises')
      .insert({
        user_id: draft.user_id,
        session_id: sessionRow.id,
        exercise_id: ex.exercise_id,
        custom_exercise_id: ex.custom_exercise_id,
        exercise_name_snapshot: ex.exercise_name_snapshot,
        prescribed_sets_snapshot: ex.prescribed_sets_snapshot,
        is_skipped: ex.is_skipped,
        sort_order: ex.sort_order,
        notes: ex.notes.trim() || null,
      })
      .select('id')
      .single();

    if (exErr || !exRow) throw exErr ?? new Error('Failed to save session exercise');

    if (ex.sets.length > 0) {
      const setPayload = ex.sets.map((s) => ({
        user_id: draft.user_id,
        session_exercise_id: exRow.id,
        set_number: s.set_number,
        weight_kg: s.weight_kg,
        reps: s.reps,
        is_completed: s.is_completed,
        completed_at: s.completed_at,
      }));
      const { error: setsErr } = await client.from('exercise_sets').insert(setPayload);
      if (setsErr) throw setsErr;
    }

    // Check Personal Record update across ALL qualifying sets (AUD-018)
    if (!ex.is_skipped && (ex.exercise_id || ex.custom_exercise_id)) {
      const qualifying = ex.sets.filter(
        (s) => s.is_completed && s.weight_kg !== null && s.weight_kg > 0 && s.reps !== null && s.reps > 0
      );
      if (qualifying.length > 0) {
        let bestWeight = 0;
        let bestReps = 0;
        let bestEst1rm: number | null = null;

        for (const s of qualifying) {
          const w = s.weight_kg ?? 0;
          const r = s.reps ?? 0;
          if (w > bestWeight) bestWeight = w;
          if (r > bestReps) bestReps = r;
          const est = calculateEstimated1RM(w, r);
          if (est !== null && (bestEst1rm === null || est > bestEst1rm)) {
            bestEst1rm = est;
          }
        }

        const prQuery = client
          .from('personal_records')
          .select('id, max_weight_kg, best_reps, estimated_1rm_kg')
          .eq('user_id', draft.user_id);

        const { data: existingPr } = ex.exercise_id
          ? await prQuery.eq('exercise_id', ex.exercise_id).maybeSingle()
          : await prQuery.eq('custom_exercise_id', ex.custom_exercise_id!).maybeSingle();

        const prevMaxWeight = existingPr ? Number(existingPr.max_weight_kg) : 0;
        const prevBestReps = existingPr ? Number(existingPr.best_reps) : 0;
        const prevEst1rm =
          existingPr && existingPr.estimated_1rm_kg !== null
            ? Number(existingPr.estimated_1rm_kg)
            : null;

        const isNewPr =
          !existingPr ||
          bestWeight > prevMaxWeight ||
          bestReps > prevBestReps ||
          (bestEst1rm !== null && (prevEst1rm === null || bestEst1rm > prevEst1rm));

        if (isNewPr) {
          const nextMaxWeight = Math.max(bestWeight, prevMaxWeight);
          const nextBestReps = Math.max(bestReps, prevBestReps);
          const nextEst1rm =
            bestEst1rm === null
              ? prevEst1rm
              : prevEst1rm === null
              ? bestEst1rm
              : Math.max(bestEst1rm, prevEst1rm);

          if (existingPr) {
            await client
              .from('personal_records')
              .update({
                max_weight_kg: nextMaxWeight,
                best_reps: nextBestReps,
                estimated_1rm_kg: nextEst1rm,
                achieved_at: new Date().toISOString(),
                session_id: sessionRow.id,
              })
              .eq('id', existingPr.id);
          } else {
            await client.from('personal_records').insert({
              user_id: draft.user_id,
              exercise_id: ex.exercise_id,
              custom_exercise_id: ex.custom_exercise_id,
              exercise_name_snapshot: ex.exercise_name_snapshot,
              max_weight_kg: nextMaxWeight,
              best_reps: nextBestReps,
              estimated_1rm_kg: nextEst1rm,
              session_id: sessionRow.id,
            });
          }
          newPrs.push({
            exercise_name: ex.exercise_name_snapshot,
            weight_kg: bestWeight,
            reps: bestReps,
            estimated_1rm: bestEst1rm,
          });
        }
      }
    }
  }

  return {
    title: draft.title,
    duration_seconds: draft.elapsed_seconds,
    completed_sets: completedSets,
    total_volume: totalVolume,
    new_prs: newPrs,
  };
}

export async function fetchWorkoutHistory(userId: string): Promise<WorkoutHistoryItem[]> {
  const client = getClient();
  const { data, error } = await client
    .from('workout_sessions')
    .select(
      `
      id, title, session_date, duration_seconds, total_volume, status,
      workout_session_exercises (
        id,
        exercise_sets (is_completed)
      )
    `
    )
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('session_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50);

  if (error || !data) return [];

  return (
    data as Array<{
      id: string;
      title: string;
      session_date: string;
      duration_seconds: number;
      total_volume: number;
      status: string;
      workout_session_exercises: Array<{ exercise_sets: Array<{ is_completed: boolean }> }>;
    }>
  ).map((row) => ({
    id: row.id,
    title: row.title,
    session_date: row.session_date,
    duration_seconds: row.duration_seconds,
    total_volume: Number(row.total_volume),
    status: row.status,
    exercise_count: row.workout_session_exercises?.length ?? 0,
    completed_sets: (row.workout_session_exercises ?? []).reduce(
      (sum, ex) => sum + (ex.exercise_sets ?? []).filter((s) => s.is_completed).length,
      0
    ),
  }));
}
