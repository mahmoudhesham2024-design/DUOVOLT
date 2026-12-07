import { describe, expect, it } from 'vitest';
import {
  calculateAttendancePercentage,
  calculateRestAwareStreak,
  evaluateCautiousRecoveryIndicators,
  evaluatePersonalMilestones,
} from '../src/lib/consistencyEngine';

describe('Phase 7 — Rest-Aware Streaks, Milestones & Recovery Indicators', () => {
  // 2026-12-07 is Monday (day 1). Rest days = Wed(3), Sat(6).
  it('preserves streak across scheduled rest days and incomplete today', () => {
    const completed = [
      '2026-12-06', // Sun (D1) - trained
      // 2026-12-05 is Sat (REST) - preserved!
      '2026-12-04', // Fri (D5) - trained
      '2026-12-03', // Thu (D4) - trained
      // 2026-12-02 is Wed (REST) - preserved!
      '2026-12-01', // Tue (D3) - trained
    ];
    // Today 2026-12-07 (Mon) not yet completed -> should NOT break yesterday's 4-session streak
    expect(calculateRestAwareStreak(completed, [3, 6], '2026-12-07')).toBe(4);
  });

  it('breaks streak on a missed past scheduled training day', () => {
    const completed = ['2026-12-06', '2026-12-03']; // Missed Fri 2026-12-04
    expect(calculateRestAwareStreak(completed, [3, 6], '2026-12-07')).toBe(1);
  });

  it('calculates attendance percentage excluding scheduled rest days', () => {
    // 7-day window ending 2026-12-07 has 2 rest days (Wed, Sat) -> 5 scheduled training days
    const completed = ['2026-12-07', '2026-12-06', '2026-12-04', '2026-12-03']; // 4 of 5 = 80%
    expect(calculateAttendancePercentage(completed, [3, 6], 7, '2026-12-07')).toBe(80);
  });

  it('unlocks personal milestones accurately', () => {
    const ms = evaluatePersonalMilestones({
      completedWorkouts: 12,
      prCount: 2,
      activeStreak: 8,
      latestWeightKg: 75.2,
      targetWeightKg: 75.0,
    });
    const map = Object.fromEntries(ms.map((m) => [m.key, m.unlocked]));
    expect(map.first_workout).toBe(true);
    expect(map.first_pr).toBe(true);
    expect(map.workouts_10).toBe(true);
    expect(map.workouts_25).toBe(false);
    expect(map.streak_7).toBe(true);
    expect(map.weight_goal).toBe(true);
  });

  it('flags cautious recovery indicators on >30% volume spike and >=5 consecutive training days', () => {
    const sessions = [
      { session_date: '2026-11-28', total_volume: 1000 },
      { session_date: '2026-12-03', total_volume: 500 },
      { session_date: '2026-12-04', total_volume: 500 },
      { session_date: '2026-12-05', total_volume: 500 },
      { session_date: '2026-12-06', total_volume: 500 },
      { session_date: '2026-12-07', total_volume: 500 },
    ];
    const flags = evaluateCautiousRecoveryIndicators(sessions, [3, 6], '2026-12-07');
    const keys = flags.map((f) => f.key);
    expect(keys).toContain('consecutive_days');
    expect(keys).toContain('volume_spike');
  });
});
