export interface MilestoneDefinition {
  key: string;
  titleKey: string;
  descKey: string;
  unlocked: boolean;
}

export interface RecoveryIndicator {
  key: 'consecutive_days' | 'missing_rest_days' | 'volume_spike' | 'high_workload';
  severity: 'info' | 'caution';
  titleKey: string;
  descKey: string;
  metricValue: number;
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay(); // 0=Sun .. 6=Sat
}

/**
 * Rest-Aware Training Streak Calculator (REQUIREMENTS.md §6.4 / AUD-007):
 * Uses local calendar dates (YYYY-MM-DD).
 * - Scheduled training day with completed session -> +1
 * - Scheduled rest day -> preserves streak (+1 if user voluntarily trained)
 * - Today (incomplete) -> does not break yesterday's streak
 * - Past missed scheduled training day -> resets streak to 0
 */
export function calculateRestAwareStreak(
  completedDates: readonly string[],
  restDayOfWeeks: readonly number[],
  todayDateStr: string
): number {
  const completedSet = new Set(completedDates);
  const restSet = new Set(restDayOfWeeks);
  const hasSchedule = restSet.size > 0;

  let streak = 0;
  let cursor = todayDateStr;

  // If today is not yet completed, start evaluating from yesterday without breaking streak
  if (!completedSet.has(todayDateStr)) {
    cursor = addDays(todayDateStr, -1);
  }

  for (let i = 0; i < 365; i += 1) {
    const didTrain = completedSet.has(cursor);
    const isScheduledRest = hasSchedule && restSet.has(getDayOfWeek(cursor));

    if (didTrain) {
      streak += 1;
    } else if (isScheduledRest) {
      // Scheduled rest day preserves active streak without incrementing
    } else {
      break;
    }

    cursor = addDays(cursor, -1);
  }

  return streak;
}

export function calculateAttendancePercentage(
  completedDates: readonly string[],
  restDayOfWeeks: readonly number[],
  windowDays: number,
  todayDateStr: string
): number {
  const completedSet = new Set(completedDates);
  const restSet = new Set(restDayOfWeeks);
  let scheduledTrainingDays = 0;
  let attended = 0;

  for (let offset = 0; offset < windowDays; offset += 1) {
    const dayStr = addDays(todayDateStr, -offset);
    const isRest = restSet.has(getDayOfWeek(dayStr));
    if (!isRest) {
      scheduledTrainingDays += 1;
      if (completedSet.has(dayStr)) {
        attended += 1;
      }
    }
  }

  if (scheduledTrainingDays === 0) return 0;
  return Math.round((attended / scheduledTrainingDays) * 100);
}

export function evaluatePersonalMilestones(stats: {
  completedWorkouts: number;
  prCount: number;
  activeStreak: number;
  latestWeightKg: number | null;
  targetWeightKg: number | null;
}): MilestoneDefinition[] {
  const weightGoalReached =
    stats.latestWeightKg !== null &&
    stats.targetWeightKg !== null &&
    Math.abs(stats.latestWeightKg - stats.targetWeightKg) <= 0.5;

  return [
    {
      key: 'first_workout',
      titleKey: 'achievements.items.first_workout.title',
      descKey: 'achievements.items.first_workout.desc',
      unlocked: stats.completedWorkouts >= 1,
    },
    {
      key: 'first_pr',
      titleKey: 'achievements.items.first_pr.title',
      descKey: 'achievements.items.first_pr.desc',
      unlocked: stats.prCount >= 1,
    },
    {
      key: 'workouts_10',
      titleKey: 'achievements.items.workouts_10.title',
      descKey: 'achievements.items.workouts_10.desc',
      unlocked: stats.completedWorkouts >= 10,
    },
    {
      key: 'workouts_25',
      titleKey: 'achievements.items.workouts_25.title',
      descKey: 'achievements.items.workouts_25.desc',
      unlocked: stats.completedWorkouts >= 25,
    },
    {
      key: 'workouts_50',
      titleKey: 'achievements.items.workouts_50.title',
      descKey: 'achievements.items.workouts_50.desc',
      unlocked: stats.completedWorkouts >= 50,
    },
    {
      key: 'streak_7',
      titleKey: 'achievements.items.streak_7.title',
      descKey: 'achievements.items.streak_7.desc',
      unlocked: stats.activeStreak >= 7,
    },
    {
      key: 'streak_30',
      titleKey: 'achievements.items.streak_30.title',
      descKey: 'achievements.items.streak_30.desc',
      unlocked: stats.activeStreak >= 30,
    },
    {
      key: 'weight_goal',
      titleKey: 'achievements.items.weight_goal.title',
      descKey: 'achievements.items.weight_goal.desc',
      unlocked: weightGoalReached,
    },
  ];
}

/**
 * Cautious Training Load & Recovery Overview (Non-diagnostic):
 * Derived strictly from recorded frequency and volume.
 */
export function evaluateCautiousRecoveryIndicators(
  sessions: ReadonlyArray<{ session_date: string; total_volume: number }>,
  restDayOfWeeks: readonly number[],
  todayDateStr: string
): RecoveryIndicator[] {
  const indicators: RecoveryIndicator[] = [];
  const completedDates = new Set(sessions.map((s) => s.session_date));
  const restSet = new Set(restDayOfWeeks);

  // 1. Consecutive training days without a rest day
  let consecutive = 0;
  let cursor = completedDates.has(todayDateStr) ? todayDateStr : addDays(todayDateStr, -1);
  for (let i = 0; i < 30; i += 1) {
    if (completedDates.has(cursor)) {
      consecutive += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  if (consecutive >= 5) {
    indicators.push({
      key: 'consecutive_days',
      severity: 'caution',
      titleKey: 'recovery.consecutiveTitle',
      descKey: 'recovery.consecutiveDesc',
      metricValue: consecutive,
    });
  }

  // 2. Last 7 days vs prior 7 days volume & session count
  let last7Vol = 0;
  let prev7Vol = 0;
  let last7Sessions = 0;
  const restDaysTrainedSet = new Set<string>();

  const sevenDaysAgo = addDays(todayDateStr, -6);
  const fourteenDaysAgo = addDays(todayDateStr, -13);

  for (const s of sessions) {
    if (s.session_date >= sevenDaysAgo && s.session_date <= todayDateStr) {
      last7Vol += Number(s.total_volume || 0);
      last7Sessions += 1;
    } else if (s.session_date >= fourteenDaysAgo && s.session_date < sevenDaysAgo) {
      prev7Vol += Number(s.total_volume || 0);
    }
    if (
      s.session_date >= fourteenDaysAgo &&
      s.session_date <= todayDateStr &&
      restSet.has(getDayOfWeek(s.session_date))
    ) {
      restDaysTrainedSet.add(s.session_date);
    }
  }

  const trainedOnRestDays = restDaysTrainedSet.size;

  if (last7Sessions >= 6) {
    indicators.push({
      key: 'high_workload',
      severity: 'caution',
      titleKey: 'recovery.highWorkloadTitle',
      descKey: 'recovery.highWorkloadDesc',
      metricValue: last7Sessions,
    });
  }

  if (trainedOnRestDays >= 2) {
    indicators.push({
      key: 'missing_rest_days',
      severity: 'caution',
      titleKey: 'recovery.missingRestTitle',
      descKey: 'recovery.missingRestDesc',
      metricValue: trainedOnRestDays,
    });
  }

  if (prev7Vol > 0) {
    const spikePct = Math.round(((last7Vol - prev7Vol) / prev7Vol) * 100);
    if (spikePct > 30) {
      indicators.push({
        key: 'volume_spike',
        severity: 'caution',
        titleKey: 'recovery.volumeSpikeTitle',
        descKey: 'recovery.volumeSpikeDesc',
        metricValue: spikePct,
      });
    }
  }

  return indicators;
}
