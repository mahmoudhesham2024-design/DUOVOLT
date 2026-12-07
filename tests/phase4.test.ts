import { describe, expect, it } from 'vitest';
import {
  aggregateVolumeByPeriod,
  computeBodyWeightTrend,
  evaluateProgressiveOverload,
  type ExerciseSessionLog,
} from '../src/lib/analyticsEngine';

describe('Phase 4 — Analytics, Progressive Overload & Body Trends', () => {
  it('returns insufficient_data when fewer than 2 sessions exist', () => {
    const single: ExerciseSessionLog[] = [
      {
        session_date: '2026-12-01',
        exercise_key: 'press',
        exercise_name: 'Machine Incline Press',
        exercise_type: 'compound',
        prescribed_sets: 3,
        sets: [
          { weight_kg: 60, reps: 10, is_completed: true },
          { weight_kg: 60, reps: 10, is_completed: true },
          { weight_kg: 60, reps: 10, is_completed: true },
        ],
      },
    ];
    expect(evaluateProgressiveOverload(single, 10).action).toBe('insufficient_data');
  });

  it('recommends +2.5kg for compound and +1.25kg for isolation after 2 consecutive target hits', () => {
    const makeLogs = (type: 'compound' | 'isolation'): ExerciseSessionLog[] => [
      {
        session_date: '2026-12-01',
        exercise_key: 'ex',
        exercise_name: 'Test Ex',
        exercise_type: type,
        prescribed_sets: 2,
        sets: [
          { weight_kg: 50, reps: 10, is_completed: true },
          { weight_kg: 50, reps: 10, is_completed: true },
        ],
      },
      {
        session_date: '2026-12-05',
        exercise_key: 'ex',
        exercise_name: 'Test Ex',
        exercise_type: type,
        prescribed_sets: 2,
        sets: [
          { weight_kg: 50, reps: 11, is_completed: true },
          { weight_kg: 50, reps: 10, is_completed: true },
        ],
      },
    ];

    const comp = evaluateProgressiveOverload(makeLogs('compound'), 10);
    expect(comp.action).toBe('increase_weight');
    expect(comp.suggested_weight_delta_kg).toBe(2.5);

    const iso = evaluateProgressiveOverload(makeLogs('isolation'), 10);
    expect(iso.action).toBe('increase_weight');
    expect(iso.suggested_weight_delta_kg).toBe(1.25);
  });

  it('flags review_technique when volume drops >15% at same or lower load', () => {
    const logs: ExerciseSessionLog[] = [
      {
        session_date: '2026-12-01',
        exercise_key: 'ex',
        exercise_name: 'Row',
        exercise_type: 'compound',
        prescribed_sets: 2,
        sets: [
          { weight_kg: 60, reps: 10, is_completed: true },
          { weight_kg: 60, reps: 10, is_completed: true },
        ],
      },
      {
        session_date: '2026-12-05',
        exercise_key: 'ex',
        exercise_name: 'Row',
        exercise_type: 'compound',
        prescribed_sets: 2,
        sets: [
          { weight_kg: 60, reps: 7, is_completed: true },
          { weight_kg: 60, reps: 6, is_completed: true },
        ],
      },
    ];
    expect(evaluateProgressiveOverload(logs, 10).action).toBe('review_technique');
  });

  it('recommends maintain when volume is stable (<=10% diff) with incomplete target reps at same weight (AUD-021)', () => {
    const logs: ExerciseSessionLog[] = [
      {
        session_date: '2026-12-01',
        exercise_key: 'ex',
        exercise_name: 'Incline Press',
        exercise_type: 'compound',
        prescribed_sets: 2,
        sets: [
          { weight_kg: 60, reps: 8, is_completed: true },
          { weight_kg: 60, reps: 8, is_completed: true },
        ],
      },
      {
        session_date: '2026-12-05',
        exercise_key: 'ex',
        exercise_name: 'Incline Press',
        exercise_type: 'compound',
        prescribed_sets: 2,
        sets: [
          { weight_kg: 60, reps: 8, is_completed: true },
          { weight_kg: 60, reps: 9, is_completed: true },
        ],
      },
    ];
    expect(evaluateProgressiveOverload(logs, 10).action).toBe('maintain');
  });

  it('aggregates monthly training volume and computes body weight trends', () => {
    const monthly = aggregateVolumeByPeriod(
      [
        { session_date: '2026-11-10', total_volume: 2000 },
        { session_date: '2026-11-17', total_volume: 2500 },
        { session_date: '2026-12-01', total_volume: 3000 },
      ],
      'monthly'
    );
    expect(monthly).toEqual([
      { period: '2026-11', volume_kg: 4500, sessions: 2 },
      { period: '2026-12', volume_kg: 3000, sessions: 1 },
    ]);

    const trend = computeBodyWeightTrend([
      { id: '1', logged_date: '2026-11-01', weight_kg: 82.0, notes: null },
      { id: '2', logged_date: '2026-12-01', weight_kg: 79.5, notes: null },
    ]);
    expect(trend.latest_kg).toBe(79.5);
    expect(trend.delta_kg).toBe(-2.5);
  });
});
