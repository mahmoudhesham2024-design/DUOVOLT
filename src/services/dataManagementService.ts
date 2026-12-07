import { supabase } from '@/lib/supabase';
import {
  BACKUP_SCHEMA_VERSION,
  remapBackupForUser,
  validateBackupPayload,
  type BackupDataTables,
  type DuovoltBackupFile,
} from '@/lib/backupEngine';
import {
  buildCsvString,
  downloadTextFile,
  openPrintablePdfReport,
} from '@/lib/dataExportEngine';
import { getLocalDateString } from '@/lib/workoutCalculations';
import type { Language } from '@/types/app';

function getClient() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  return supabase;
}

export async function exportWorkoutsCsv(userId: string): Promise<void> {
  const client = getClient();
  const { data, error } = await client
    .from('workout_sessions')
    .select('session_date, title, status, duration_seconds, total_volume, notes')
    .eq('user_id', userId)
    .order('session_date', { ascending: false });
  if (error) throw error;

  const csv = buildCsvString(
    ['Date', 'Title', 'Status', 'Duration (s)', 'Total Volume (kg)', 'Notes'],
    (data ?? []).map((r) => [
      r.session_date,
      r.title,
      r.status,
      r.duration_seconds,
      r.total_volume,
      r.notes ?? '',
    ])
  );
  downloadTextFile(`duovolt_workouts_${getLocalDateString()}.csv`, csv, 'text/csv;charset=utf-8');
}

export async function exportBodyCsv(userId: string): Promise<void> {
  const client = getClient();
  const [weights, meas] = await Promise.all([
    client
      .from('body_weight_logs')
      .select('logged_date, weight_kg, notes')
      .eq('user_id', userId)
      .order('logged_date', { ascending: false }),
    client
      .from('body_measurements')
      .select('logged_date, height_cm, waist_cm, chest_cm, arms_cm, thighs_cm, hips_cm, notes')
      .eq('user_id', userId)
      .order('logged_date', { ascending: false }),
  ]);
  if (weights.error) throw weights.error;
  if (meas.error) throw meas.error;

  const rows: Array<Array<unknown>> = [
    ...(weights.data ?? []).map((w) => ['weight', w.logged_date, w.weight_kg, '', '', '', '', '', '', w.notes ?? '']),
    ...(meas.data ?? []).map((m) => [
      'measurement',
      m.logged_date,
      '',
      m.height_cm ?? '',
      m.waist_cm ?? '',
      m.chest_cm ?? '',
      m.arms_cm ?? '',
      m.thighs_cm ?? '',
      m.hips_cm ?? '',
      m.notes ?? '',
    ]),
  ];

  const csv = buildCsvString(
    ['Record Type', 'Date', 'Weight (kg)', 'Height (cm)', 'Waist (cm)', 'Chest (cm)', 'Arms (cm)', 'Thighs (cm)', 'Hips (cm)', 'Notes'],
    rows
  );
  downloadTextFile(`duovolt_body_progress_${getLocalDateString()}.csv`, csv, 'text/csv;charset=utf-8');
}

export async function exportNutritionCsv(userId: string): Promise<void> {
  const client = getClient();
  const { data, error } = await client
    .from('nutrition_logs')
    .select(
      `
      log_date,
      nutrition_meals (
        meal_category,
        nutrition_food_items (food_name, quantity, unit, calories, protein_g, carbs_g, fat_g)
      )
    `
    )
    .eq('user_id', userId)
    .order('log_date', { ascending: false });
  if (error) throw error;

  const rows: Array<Array<unknown>> = [];
  for (const log of (data ?? []) as unknown as Array<{
    log_date: string;
    nutrition_meals: Array<{
      meal_category: string;
      nutrition_food_items: Array<{
        food_name: string;
        quantity: number;
        unit: string;
        calories: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
      }>;
    }>;
  }>) {
    for (const meal of log.nutrition_meals ?? []) {
      for (const item of meal.nutrition_food_items ?? []) {
        rows.push([
          log.log_date,
          meal.meal_category,
          item.food_name,
          item.quantity,
          item.unit,
          item.calories,
          item.protein_g,
          item.carbs_g,
          item.fat_g,
        ]);
      }
    }
  }

  const csv = buildCsvString(
    ['Date', 'Meal', 'Food', 'Quantity', 'Unit', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)'],
    rows
  );
  downloadTextFile(`duovolt_nutrition_${getLocalDateString()}.csv`, csv, 'text/csv;charset=utf-8');
}

export async function generatePrintablePdfReport(
  userId: string,
  language: Language
): Promise<void> {
  const client = getClient();
  const [sessionsRes, prsRes, weightsRes] = await Promise.all([
    client
      .from('workout_sessions')
      .select('session_date, title, duration_seconds, total_volume')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('session_date', { ascending: false })
      .limit(20),
    client
      .from('personal_records')
      .select('exercise_name_snapshot, max_weight_kg, best_reps, estimated_1rm_kg')
      .eq('user_id', userId)
      .order('max_weight_kg', { ascending: false })
      .limit(20),
    client
      .from('body_weight_logs')
      .select('logged_date, weight_kg')
      .eq('user_id', userId)
      .order('logged_date', { ascending: false })
      .limit(15),
  ]);

  const isAr = language === 'ar';
  openPrintablePdfReport(
    isAr ? 'تقرير التقدم الشخصي — DUOVOLT' : 'DUOVOLT Personal Progress Report',
    language,
    getLocalDateString(),
    [
      {
        heading: isAr ? 'آخر الجلسات المكتملة' : 'Recent Completed Workouts',
        columns: isAr
          ? ['التاريخ', 'العنوان', 'المدة (ث)', 'الحجم (كجم)']
          : ['Date', 'Title', 'Duration (s)', 'Volume (kg)'],
        rows: (sessionsRes.data ?? []).map((s) => [
          String(s.session_date),
          String(s.title),
          String(s.duration_seconds),
          String(s.total_volume),
        ]),
      },
      {
        heading: isAr ? 'الأرقام القياسية الشخصية (1RM تقديري)' : 'Personal Records (Estimated 1RM)',
        columns: isAr
          ? ['التمرين', 'أعلى وزن (كجم)', 'أفضل تكرارات', '1RM تقديري (كجم)']
          : ['Exercise', 'Max Weight (kg)', 'Best Reps', 'Estimated 1RM (kg)'],
        rows: (prsRes.data ?? []).map((p) => [
          String(p.exercise_name_snapshot),
          String(p.max_weight_kg),
          String(p.best_reps),
          p.estimated_1rm_kg !== null ? String(p.estimated_1rm_kg) : '—',
        ]),
      },
      {
        heading: isAr ? 'سجل وزن الجسم' : 'Body Weight History',
        columns: isAr ? ['التاريخ', 'الوزن (كجم)'] : ['Date', 'Weight (kg)'],
        rows: (weightsRes.data ?? []).map((w) => [String(w.logged_date), String(w.weight_kg)]),
      },
    ]
  );
}

export async function exportJsonBackup(userId: string): Promise<DuovoltBackupFile> {
  const client = getClient();
  const tableNames: Array<keyof BackupDataTables> = [
    'custom_exercises',
    'workout_splits',
    'split_days',
    'day_exercises',
    'workout_sessions',
    'workout_session_exercises',
    'exercise_sets',
    'body_weight_logs',
    'body_measurements',
    'nutrition_logs',
    'nutrition_meals',
    'nutrition_food_items',
    'user_goals',
    'milestones',
  ];

  const results = await Promise.all(
    tableNames.map((tbl) => client.from(tbl).select('*').eq('user_id', userId))
  );

  const data = {} as BackupDataTables;
  const record_counts: Record<string, number> = {};

  tableNames.forEach((tbl, idx) => {
    if (results[idx].error) throw results[idx].error;
    const rows = (results[idx].data ?? []) as Array<Record<string, unknown>>;
    data[tbl] = rows;
    record_counts[tbl] = rows.length;
  });

  const backup: DuovoltBackupFile = {
    schema_version: BACKUP_SCHEMA_VERSION,
    app: 'DUOVOLT',
    exported_at: new Date().toISOString(),
    record_counts,
    data,
  };

  downloadTextFile(
    `duovolt_backup_${getLocalDateString()}.json`,
    JSON.stringify(backup, null, 2),
    'application/json;charset=utf-8'
  );
  return backup;
}

export async function restoreJsonBackup(
  userId: string,
  rawText: string,
  byteLength: number,
  mode: 'merge' | 'replace'
): Promise<{ restoredRecords: number }> {
  const validation = validateBackupPayload(rawText, byteLength);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const client = getClient();
  const remapped = remapBackupForUser(validation.backup, userId);

  // In replace mode, clear restorable tables in reverse dependency order
  // (never deletes profiles, auth.users, or progress_photos binaries)
  if (mode === 'replace') {
    const deleteOrder: Array<keyof BackupDataTables> = [
      'exercise_sets',
      'workout_session_exercises',
      'workout_sessions',
      'day_exercises',
      'split_days',
      'workout_splits',
      'custom_exercises',
      'body_weight_logs',
      'body_measurements',
      'nutrition_food_items',
      'nutrition_meals',
      'nutrition_logs',
      'user_goals',
      'milestones',
    ];
    for (const tbl of deleteOrder) {
      const { error } = await client.from(tbl).delete().eq('user_id', userId);
      if (error) throw error;
    }
  }

  let restoredRecords = 0;

  // Insert in strict topological parent-to-child order
  const insertSimple = async (tbl: keyof BackupDataTables, rows: Array<Record<string, unknown>>) => {
    if (rows.length === 0) return;
    const { error } = await client.from(tbl).insert(rows);
    if (error) throw error;
    restoredRecords += rows.length;
  };

  await insertSimple('custom_exercises', remapped.custom_exercises);
  await insertSimple('workout_splits', remapped.workout_splits);
  await insertSimple('split_days', remapped.split_days);
  await insertSimple('day_exercises', remapped.day_exercises);
  await insertSimple('workout_sessions', remapped.workout_sessions);
  await insertSimple('workout_session_exercises', remapped.workout_session_exercises);
  await insertSimple('exercise_sets', remapped.exercise_sets);
  await insertSimple('body_weight_logs', remapped.body_weight_logs);
  await insertSimple('body_measurements', remapped.body_measurements);
  await insertSimple('user_goals', remapped.user_goals);

  // Nutrition logs have UNIQUE (user_id, log_date): merge cleanly on conflict
  if (remapped.nutrition_logs.length > 0) {
    const logIdRemap = new Map<string, string>();
    for (const log of remapped.nutrition_logs) {
      const { data: upserted, error } = await client
        .from('nutrition_logs')
        .upsert(log, { onConflict: 'user_id,log_date' })
        .select('id')
        .single();
      if (error || !upserted) throw error ?? new Error('Nutrition log restore failed');
      logIdRemap.set(String(log.id), String(upserted.id));
      restoredRecords += 1;
    }

    const mealsAdjusted = remapped.nutrition_meals.map((m) => ({
      ...m,
      nutrition_log_id: logIdRemap.get(String(m.nutrition_log_id)) ?? m.nutrition_log_id,
    }));
    await insertSimple('nutrition_meals', mealsAdjusted);
    await insertSimple('nutrition_food_items', remapped.nutrition_food_items);
  }

  if (remapped.milestones.length > 0) {
    const { error } = await client.from('milestones').upsert(remapped.milestones, {
      onConflict: 'user_id,milestone_key',
      ignoreDuplicates: true,
    });
    if (error) throw error;
    restoredRecords += remapped.milestones.length;
  }

  return { restoredRecords };
}
