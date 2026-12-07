import { supabase } from '@/lib/supabase';
import type { ExerciseSessionLog } from '@/lib/analyticsEngine';
import type { ExerciseType } from '@/types/workout';

export interface PersonalRecordRow {
  id: string;
  exercise_name_snapshot: string;
  max_weight_kg: number;
  best_reps: number;
  estimated_1rm_kg: number | null;
  achieved_at: string;
}

export interface CompletedSessionMetric {
  id: string;
  session_date: string;
  total_volume: number;
  duration_seconds: number;
}

export interface AnalyticsBundle {
  sessions: CompletedSessionMetric[];
  exerciseLogs: ExerciseSessionLog[];
  personalRecords: PersonalRecordRow[];
}

function getClient() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  return supabase;
}

export async function fetchAnalyticsBundle(userId: string): Promise<AnalyticsBundle> {
  const client = getClient();

  const [sessionsRes, prsRes] = await Promise.all([
    client
      .from('workout_sessions')
      .select(
        `
        id, session_date, total_volume, duration_seconds,
        workout_session_exercises (
          exercise_id, custom_exercise_id, exercise_name_snapshot, prescribed_sets_snapshot, is_skipped,
          exercise:exercises (exercise_type, muscle_group),
          custom_exercise:custom_exercises (exercise_type, muscle_group),
          exercise_sets (weight_kg, reps, is_completed)
        )
      `
      )
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('session_date', { ascending: true }),
    client
      .from('personal_records')
      .select('id, exercise_name_snapshot, max_weight_kg, best_reps, estimated_1rm_kg, achieved_at')
      .eq('user_id', userId)
      .order('max_weight_kg', { ascending: false }),
  ]);

  if (sessionsRes.error) throw sessionsRes.error;
  if (prsRes.error) throw prsRes.error;

  const sessions: CompletedSessionMetric[] = [];
  const exerciseLogs: ExerciseSessionLog[] = [];

  for (const s of (sessionsRes.data ?? []) as unknown as Array<{
    id: string;
    session_date: string;
    total_volume: number;
    duration_seconds: number;
    workout_session_exercises: Array<{
      exercise_id: string | null;
      custom_exercise_id: string | null;
      exercise_name_snapshot: string;
      prescribed_sets_snapshot: number;
      is_skipped: boolean;
      exercise?: { exercise_type?: ExerciseType; muscle_group?: string } | null;
      custom_exercise?: { exercise_type?: ExerciseType; muscle_group?: string } | null;
      exercise_sets: Array<{ weight_kg: number | null; reps: number | null; is_completed: boolean }>;
    }>;
  }>) {
    sessions.push({
      id: s.id,
      session_date: s.session_date,
      total_volume: Number(s.total_volume),
      duration_seconds: s.duration_seconds,
    });

    for (const ex of s.workout_session_exercises ?? []) {
      if (ex.is_skipped) continue;
      exerciseLogs.push({
        session_date: s.session_date,
        exercise_key: ex.exercise_id ?? ex.custom_exercise_id ?? ex.exercise_name_snapshot,
        exercise_name: ex.exercise_name_snapshot,
        exercise_type: ex.exercise?.exercise_type ?? ex.custom_exercise?.exercise_type ?? 'isolation',
        muscle_group: ex.exercise?.muscle_group ?? ex.custom_exercise?.muscle_group,
        prescribed_sets: ex.prescribed_sets_snapshot,
        sets: (ex.exercise_sets ?? []).map((st) => ({
          weight_kg: Number(st.weight_kg ?? 0),
          reps: Number(st.reps ?? 0),
          is_completed: Boolean(st.is_completed),
        })),
      });
    }
  }

  return {
    sessions,
    exerciseLogs,
    personalRecords: (prsRes.data ?? []) as PersonalRecordRow[],
  };
}
