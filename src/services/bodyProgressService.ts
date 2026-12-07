import { supabase } from '@/lib/supabase';
import type { BodyWeightPoint } from '@/lib/analyticsEngine';

export interface BodyMeasurementRow {
  id: string;
  logged_date: string;
  height_cm: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  arms_cm: number | null;
  thighs_cm: number | null;
  hips_cm: number | null;
  notes: string | null;
}

export interface TargetWeightGoal {
  id: string;
  target_value: number;
  target_date: string | null;
}

function getClient() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  return supabase;
}

export async function fetchWeightLogs(userId: string): Promise<BodyWeightPoint[]> {
  const client = getClient();
  const { data, error } = await client
    .from('body_weight_logs')
    .select('id, logged_date, weight_kg, notes')
    .eq('user_id', userId)
    .order('logged_date', { ascending: true });
  if (error) throw error;
  return ((data ?? []) as Array<{ id: string; logged_date: string; weight_kg: number; notes: string | null }>).map(
    (r) => ({ ...r, weight_kg: Number(r.weight_kg) })
  );
}

export async function addWeightLog(
  userId: string,
  loggedDate: string,
  weightKg: number,
  notes?: string
): Promise<void> {
  const client = getClient();
  // Always inserts a new dated record — never overwrites historical entries
  const { error } = await client.from('body_weight_logs').insert({
    user_id: userId,
    logged_date: loggedDate,
    weight_kg: weightKg,
    notes: notes?.trim() || null,
  });
  if (error) throw error;
}

export async function fetchBodyMeasurements(userId: string): Promise<BodyMeasurementRow[]> {
  const client = getClient();
  const { data, error } = await client
    .from('body_measurements')
    .select('id, logged_date, height_cm, waist_cm, chest_cm, arms_cm, thighs_cm, hips_cm, notes')
    .eq('user_id', userId)
    .order('logged_date', { ascending: false });
  if (error) throw error;
  return (data ?? []) as BodyMeasurementRow[];
}

export async function addBodyMeasurement(
  userId: string,
  payload: Omit<BodyMeasurementRow, 'id'>
): Promise<void> {
  const client = getClient();
  const { error } = await client.from('body_measurements').insert({
    user_id: userId,
    logged_date: payload.logged_date,
    height_cm: payload.height_cm,
    waist_cm: payload.waist_cm,
    chest_cm: payload.chest_cm,
    arms_cm: payload.arms_cm,
    thighs_cm: payload.thighs_cm,
    hips_cm: payload.hips_cm,
    notes: payload.notes?.trim() || null,
  });
  if (error) throw error;
}

export async function fetchTargetWeightGoal(userId: string): Promise<TargetWeightGoal | null> {
  const client = getClient();
  const { data, error } = await client
    .from('user_goals')
    .select('id, target_value, target_date')
    .eq('user_id', userId)
    .eq('goal_type', 'target_weight')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.target_value === null) return null;
  return {
    id: data.id,
    target_value: Number(data.target_value),
    target_date: data.target_date,
  };
}

export async function saveTargetWeightGoal(
  userId: string,
  targetKg: number,
  targetDate?: string | null
): Promise<void> {
  const client = getClient();
  const existing = await fetchTargetWeightGoal(userId);
  if (existing) {
    const { error } = await client
      .from('user_goals')
      .update({ target_value: targetKg, target_date: targetDate || null })
      .eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await client.from('user_goals').insert({
      user_id: userId,
      goal_type: 'target_weight',
      title: 'Target Body Weight',
      target_value: targetKg,
      unit: 'kg',
      target_date: targetDate || null,
      status: 'active',
    });
    if (error) throw error;
  }
}
