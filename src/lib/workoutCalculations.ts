import type { ActiveSessionExerciseDraft, PreviousPerformance } from '@/types/workout';
import type { Language } from '@/types/app';

/**
 * Standardized Epley Estimated 1RM Formula (AUD-007):
 * - reps === 1 -> weight
 * - 2 <= reps <= 15 -> round1(weight * (1 + reps / 30))
 * - reps > 15 or weight <= 0 or reps <= 0 -> null (unreliable above 15 reps)
 */
export function calculateEstimated1RM(weightKg: number | null, reps: number | null): number | null {
  if (weightKg === null || reps === null) return null;
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps)) return null;
  if (weightKg <= 0 || reps <= 0 || reps > 15) return null;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  const estimate = weightKg * (1 + reps / 30);
  return Math.round(estimate * 10) / 10;
}

export function calculateSetVolume(
  weightKg: number | null,
  reps: number | null,
  isCompleted: boolean
): number {
  if (!isCompleted || weightKg === null || reps === null) return 0;
  if (weightKg <= 0 || reps <= 0) return 0;
  return Math.round(weightKg * reps * 100) / 100;
}

export function calculateSessionVolume(exercises: ActiveSessionExerciseDraft[]): number {
  let total = 0;
  for (const ex of exercises) {
    if (ex.is_skipped) continue;
    for (const set of ex.sets) {
      total += calculateSetVolume(set.weight_kg, set.reps, set.is_completed);
    }
  }
  return Math.round(total * 100) / 100;
}

export function countCompletedSets(exercises: ActiveSessionExerciseDraft[]): number {
  let count = 0;
  for (const ex of exercises) {
    if (ex.is_skipped) continue;
    for (const set of ex.sets) {
      if (set.is_completed) count += 1;
    }
  }
  return count;
}

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `${String(hours).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatPreviousPerformance(
  prev: PreviousPerformance | null | undefined,
  lang: Language
): string | null {
  if (!prev) return null;
  if (lang === 'ar') {
    return `آخر جلسة: ${prev.weight_kg} كجم × ${prev.reps} تكرار`;
  }
  return `Last session: ${prev.weight_kg} KG × ${prev.reps} reps`;
}
