import { describe, expect, it } from 'vitest';
import {
  calculateEstimated1RM,
  calculateSessionVolume,
  calculateSetVolume,
  countCompletedSets,
  formatDurationClock,
  formatPreviousPerformance,
} from '../src/lib/workoutCalculations';
import type { ActiveSessionExerciseDraft } from '../src/types/workout';

describe('Phase 3 — Workout Calculations & Epley 1RM (AUD-007)', () => {
  it('computes Epley 1RM accurately for 1..15 reps', () => {
    expect(calculateEstimated1RM(100, 1)).toBe(100);
    expect(calculateEstimated1RM(60, 10)).toBe(80);
    expect(calculateEstimated1RM(100, 15)).toBe(150);
  });

  it('returns null for unreliable high reps (>15, including 37) or invalid inputs', () => {
    expect(calculateEstimated1RM(60, 16)).toBeNull();
    expect(calculateEstimated1RM(60, 37)).toBeNull();
    expect(calculateEstimated1RM(0, 10)).toBeNull();
    expect(calculateEstimated1RM(60, 0)).toBeNull();
    expect(calculateEstimated1RM(null, 10)).toBeNull();
  });

  it('calculates completed set and session volume while ignoring skipped exercises', () => {
    expect(calculateSetVolume(60, 10, true)).toBe(600);
    expect(calculateSetVolume(60, 10, false)).toBe(0);

    const exercises: ActiveSessionExerciseDraft[] = [
      {
        id: '1',
        exercise_id: 'ex-1',
        custom_exercise_id: null,
        exercise_name_snapshot: 'Machine Incline Press',
        prescribed_sets_snapshot: 2,
        rest_seconds: 90,
        is_skipped: false,
        sort_order: 1,
        notes: '',
        sets: [
          { id: 's1', set_number: 1, weight_kg: 60, reps: 10, is_completed: true, completed_at: null },
          { id: 's2', set_number: 2, weight_kg: 60, reps: 8, is_completed: true, completed_at: null },
        ],
      },
      {
        id: '2',
        exercise_id: 'ex-2',
        custom_exercise_id: null,
        exercise_name_snapshot: 'Skipped Exercise',
        prescribed_sets_snapshot: 1,
        rest_seconds: 60,
        is_skipped: true,
        sort_order: 2,
        notes: '',
        sets: [
          { id: 's3', set_number: 1, weight_kg: 100, reps: 10, is_completed: true, completed_at: null },
        ],
      },
    ];

    expect(calculateSessionVolume(exercises)).toBe(1080);
    expect(countCompletedSets(exercises)).toBe(2);
  });

  it('formats duration clock and bilingual previous performance labels', () => {
    expect(formatDurationClock(90)).toBe('01:30');
    expect(formatDurationClock(3665)).toBe('01:01:05');
    expect(
      formatPreviousPerformance({ weight_kg: 60, reps: 10, session_date: '2026-12-01' }, 'en')
    ).toBe('Last session: 60 KG × 10 reps');
    expect(
      formatPreviousPerformance({ weight_kg: 60, reps: 10, session_date: '2026-12-01' }, 'ar')
    ).toBe('آخر جلسة: 60 كجم × 10 تكرار');
  });
});
