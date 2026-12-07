import { calculateEstimated1RM } from '@/lib/workoutCalculations';
import type { ExerciseType } from '@/types/workout';

export interface ExerciseSessionLog {
  session_date: string; // YYYY-MM-DD
  exercise_key: string;
  exercise_name: string;
  exercise_type: ExerciseType;
  muscle_group?: string;
  prescribed_sets: number;
  sets: Array<{ weight_kg: number; reps: number; is_completed: boolean }>;
}

export interface ExerciseProgressionPoint {
  session_date: string;
  max_weight_kg: number;
  best_reps: number;
  volume_kg: number;
  estimated_1rm_kg: number | null;
}

export type OverloadAction =
  | 'insufficient_data'
  | 'increase_weight'
  | 'increase_reps'
  | 'maintain'
  | 'review_technique';

export interface OverloadSuggestion {
  exercise_key: string;
  exercise_name: string;
  action: OverloadAction;
  suggested_weight_delta_kg: number;
  suggested_rep_delta: number;
  latest_weight_kg: number;
  latest_volume_kg: number;
  rule_key: string;
}

export interface VolumeBucket {
  period: string;
  volume_kg: number;
  sessions: number;
}

export interface BodyWeightPoint {
  id: string;
  logged_date: string;
  weight_kg: number;
  notes: string | null;
}

export interface WeightTrendSummary {
  latest_kg: number | null;
  first_kg: number | null;
  delta_kg: number | null;
  average_last_7_kg: number | null;
}

export function buildExerciseProgression(logs: ExerciseSessionLog[]): ExerciseProgressionPoint[] {
  const sorted = [...logs].sort((a, b) => a.session_date.localeCompare(b.session_date));
  return sorted.map((log) => {
    const completed = log.sets.filter((s) => s.is_completed && s.weight_kg > 0 && s.reps > 0);
    let maxWeight = 0;
    let bestReps = 0;
    let volume = 0;
    let best1rm: number | null = null;

    for (const s of completed) {
      if (s.weight_kg > maxWeight) maxWeight = s.weight_kg;
      if (s.reps > bestReps) bestReps = s.reps;
      volume += s.weight_kg * s.reps;
      const est = calculateEstimated1RM(s.weight_kg, s.reps);
      if (est !== null && (best1rm === null || est > best1rm)) {
        best1rm = est;
      }
    }

    return {
      session_date: log.session_date,
      max_weight_kg: Math.round(maxWeight * 10) / 10,
      best_reps: bestReps,
      volume_kg: Math.round(volume * 10) / 10,
      estimated_1rm_kg: best1rm,
    };
  });
}

/**
 * Transparent Progressive Overload Engine (AUD-007):
 * Evaluates strictly the last 2 completed sessions for the same exercise.
 */
export function evaluateProgressiveOverload(
  logs: ExerciseSessionLog[],
  targetRepsUpper = 10
): OverloadSuggestion {
  const sorted = [...logs].sort((a, b) => a.session_date.localeCompare(b.session_date));
  const latest = sorted[sorted.length - 1];

  if (sorted.length < 2 || !latest) {
    return {
      exercise_key: latest?.exercise_key ?? '',
      exercise_name: latest?.exercise_name ?? '',
      action: 'insufficient_data',
      suggested_weight_delta_kg: 0,
      suggested_rep_delta: 0,
      latest_weight_kg: 0,
      latest_volume_kg: 0,
      rule_key: 'analytics.overload.ruleInsufficient',
    };
  }

  const prev = sorted[sorted.length - 2];
  const calcStats = (entry: ExerciseSessionLog) => {
    const done = entry.sets.filter((s) => s.is_completed && s.weight_kg > 0 && s.reps > 0);
    const maxWeight = done.reduce((m, s) => Math.max(m, s.weight_kg), 0);
    const volume = done.reduce((sum, s) => sum + s.weight_kg * s.reps, 0);
    const allHitUpper =
      done.length >= Math.max(1, entry.prescribed_sets) &&
      done.every((s) => s.reps >= targetRepsUpper);
    return { done, maxWeight, volume, allHitUpper };
  };

  const currStats = calcStats(latest);
  const prevStats = calcStats(prev);

  // 1. Volume dropped > 15% at same or lower load -> Review technique / recovery
  if (
    prevStats.volume > 0 &&
    currStats.maxWeight <= prevStats.maxWeight &&
    (prevStats.volume - currStats.volume) / prevStats.volume > 0.15
  ) {
    return {
      exercise_key: latest.exercise_key,
      exercise_name: latest.exercise_name,
      action: 'review_technique',
      suggested_weight_delta_kg: 0,
      suggested_rep_delta: 0,
      latest_weight_kg: currStats.maxWeight,
      latest_volume_kg: Math.round(currStats.volume),
      rule_key: 'analytics.overload.ruleDrop',
    };
  }

  // 2. Both consecutive sessions hit upper rep target at same weight -> Increase weight
  if (
    currStats.allHitUpper &&
    prevStats.allHitUpper &&
    currStats.maxWeight === prevStats.maxWeight &&
    currStats.maxWeight > 0
  ) {
    const delta = latest.exercise_type === 'compound' ? 2.5 : 1.25;
    return {
      exercise_key: latest.exercise_key,
      exercise_name: latest.exercise_name,
      action: 'increase_weight',
      suggested_weight_delta_kg: delta,
      suggested_rep_delta: 0,
      latest_weight_kg: currStats.maxWeight,
      latest_volume_kg: Math.round(currStats.volume),
      rule_key: 'analytics.overload.ruleIncreaseWeight',
    };
  }

  // 3. Same weight, incomplete target reps, stable volume (<=10% diff) -> Maintain (AUD-021)
  const volumeDiffRatio =
    prevStats.volume > 0 ? Math.abs(currStats.volume - prevStats.volume) / prevStats.volume : 1;

  if (
    currStats.maxWeight === prevStats.maxWeight &&
    !currStats.allHitUpper &&
    volumeDiffRatio <= 0.1
  ) {
    return {
      exercise_key: latest.exercise_key,
      exercise_name: latest.exercise_name,
      action: 'maintain',
      suggested_weight_delta_kg: 0,
      suggested_rep_delta: 0,
      latest_weight_kg: currStats.maxWeight,
      latest_volume_kg: Math.round(currStats.volume),
      rule_key: 'analytics.overload.ruleMaintain',
    };
  }

  // 4. Weight increased recently OR reps below upper target with progression -> Increase reps
  if (currStats.maxWeight > prevStats.maxWeight || !currStats.allHitUpper) {
    return {
      exercise_key: latest.exercise_key,
      exercise_name: latest.exercise_name,
      action: 'increase_reps',
      suggested_weight_delta_kg: 0,
      suggested_rep_delta: 1,
      latest_weight_kg: currStats.maxWeight,
      latest_volume_kg: Math.round(currStats.volume),
      rule_key: 'analytics.overload.ruleIncreaseReps',
    };
  }

  return {
    exercise_key: latest.exercise_key,
    exercise_name: latest.exercise_name,
    action: 'maintain',
    suggested_weight_delta_kg: 0,
    suggested_rep_delta: 0,
    latest_weight_kg: currStats.maxWeight,
    latest_volume_kg: Math.round(currStats.volume),
    rule_key: 'analytics.overload.ruleMaintain',
  };
}

export function filterByDateRange<T extends { session_date?: string; logged_date?: string }>(
  items: T[],
  rangeDays: number | 'all',
  referenceDate: Date = new Date()
): T[] {
  if (rangeDays === 'all') return items;
  const cutoffMs = referenceDate.getTime() - rangeDays * 24 * 60 * 60 * 1000;
  return items.filter((item) => {
    const raw = item.session_date ?? item.logged_date;
    if (!raw) return false;
    return new Date(`${raw}T00:00:00`).getTime() >= cutoffMs;
  });
}

export function aggregateVolumeByPeriod(
  sessions: Array<{ session_date: string; total_volume: number }>,
  granularity: 'weekly' | 'monthly'
): VolumeBucket[] {
  const buckets = new Map<string, VolumeBucket>();

  for (const s of sessions) {
    let key: string;
    if (granularity === 'monthly') {
      key = s.session_date.slice(0, 7); // YYYY-MM
    } else {
      const d = new Date(`${s.session_date}T00:00:00`);
      const day = d.getDay();
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - day);
      key = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(
        weekStart.getDate()
      ).padStart(2, '0')}`;
    }

    const existing = buckets.get(key) ?? { period: key, volume_kg: 0, sessions: 0 };
    existing.volume_kg = Math.round((existing.volume_kg + Number(s.total_volume)) * 10) / 10;
    existing.sessions += 1;
    buckets.set(key, existing);
  }

  return [...buckets.values()].sort((a, b) => a.period.localeCompare(b.period));
}

export function computeBodyWeightTrend(logs: BodyWeightPoint[]): WeightTrendSummary {
  if (logs.length === 0) {
    return { latest_kg: null, first_kg: null, delta_kg: null, average_last_7_kg: null };
  }
  const sorted = [...logs].sort((a, b) => a.logged_date.localeCompare(b.logged_date));
  const first = sorted[0].weight_kg;
  const latest = sorted[sorted.length - 1].weight_kg;
  const last7 = sorted.slice(-7);
  const avg7 = last7.reduce((sum, item) => sum + item.weight_kg, 0) / last7.length;

  return {
    latest_kg: Math.round(latest * 10) / 10,
    first_kg: Math.round(first * 10) / 10,
    delta_kg: Math.round((latest - first) * 10) / 10,
    average_last_7_kg: Math.round(avg7 * 10) / 10,
  };
}
