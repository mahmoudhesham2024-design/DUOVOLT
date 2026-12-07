import { supabase } from '@/lib/supabase';

export interface CalendarSessionItem {
  id: string;
  title: string;
  session_date: string;
  total_volume: number;
  duration_seconds: number;
}

export interface NotificationPreferencesRow {
  workout_reminders: boolean;
  rest_timer_alerts: boolean;
  weight_reminders: boolean;
  measurement_reminders: boolean;
  weekly_reports: boolean;
  pr_alerts: boolean;
  milestone_alerts: boolean;
  reminder_time: string | null;
}

export interface ConsistencyDataBundle {
  sessions: CalendarSessionItem[];
  restDayOfWeeks: number[];
  prCount: number;
  latestWeightKg: number | null;
  targetWeightKg: number | null;
}

function getClient() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  return supabase;
}

export async function fetchConsistencyBundle(userId: string): Promise<ConsistencyDataBundle> {
  const client = getClient();
  const [sessionsRes, splitRes, prRes, weightRes, goalRes] = await Promise.all([
    client
      .from('workout_sessions')
      .select('id, title, session_date, total_volume, duration_seconds')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('session_date', { ascending: false }),
    client
      .from('workout_splits')
      .select('id, split_days (day_of_week, is_rest_day)')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle(),
    client
      .from('personal_records')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
    client
      .from('body_weight_logs')
      .select('weight_kg')
      .eq('user_id', userId)
      .order('logged_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    client
      .from('user_goals')
      .select('target_value')
      .eq('user_id', userId)
      .eq('goal_type', 'target_weight')
      .eq('status', 'active')
      .limit(1)
      .maybeSingle(),
  ]);

  if (sessionsRes.error) throw sessionsRes.error;

  const restDays =
    (
      splitRes.data as unknown as {
        split_days?: Array<{ day_of_week: number; is_rest_day: boolean }>;
      } | null
    )?.split_days
      ?.filter((d) => d.is_rest_day)
      .map((d) => d.day_of_week) ?? [];

  return {
    sessions: ((sessionsRes.data ?? []) as CalendarSessionItem[]).map((s) => ({
      ...s,
      total_volume: Number(s.total_volume),
    })),
    restDayOfWeeks: restDays,
    prCount: prRes.count ?? 0,
    latestWeightKg: weightRes.data ? Number(weightRes.data.weight_kg) : null,
    targetWeightKg:
      goalRes.data && goalRes.data.target_value !== null
        ? Number(goalRes.data.target_value)
        : null,
  };
}

export async function syncUnlockedMilestones(
  userId: string,
  unlockedKeys: string[]
): Promise<void> {
  if (unlockedKeys.length === 0) return;
  const client = getClient();
  const rows = unlockedKeys.map((key) => ({
    user_id: userId,
    milestone_key: key,
  }));
  await client.from('milestones').upsert(rows, {
    onConflict: 'user_id,milestone_key',
    ignoreDuplicates: true,
  });
}

export async function fetchNotificationPreferences(
  userId: string
): Promise<NotificationPreferencesRow> {
  const client = getClient();
  const { data, error } = await client
    .from('notification_preferences')
    .select(
      'workout_reminders, rest_timer_alerts, weight_reminders, measurement_reminders, weekly_reports, pr_alerts, milestone_alerts, reminder_time'
    )
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (
    (data as NotificationPreferencesRow | null) ?? {
      workout_reminders: false,
      rest_timer_alerts: true,
      weight_reminders: false,
      measurement_reminders: false,
      weekly_reports: false,
      pr_alerts: true,
      milestone_alerts: true,
      reminder_time: null,
    }
  );
}

export async function saveNotificationPreferences(
  userId: string,
  prefs: NotificationPreferencesRow
): Promise<void> {
  const client = getClient();
  const { error } = await client
    .from('notification_preferences')
    .upsert({ user_id: userId, ...prefs }, { onConflict: 'user_id' });
  if (error) throw error;
}
