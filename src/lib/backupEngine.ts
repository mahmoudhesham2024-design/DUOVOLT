export const BACKUP_SCHEMA_VERSION = '1.0.0';
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB (AUD-006)

export interface BackupDataTables {
  custom_exercises: Array<Record<string, unknown>>;
  workout_splits: Array<Record<string, unknown>>;
  split_days: Array<Record<string, unknown>>;
  day_exercises: Array<Record<string, unknown>>;
  workout_sessions: Array<Record<string, unknown>>;
  workout_session_exercises: Array<Record<string, unknown>>;
  exercise_sets: Array<Record<string, unknown>>;
  body_weight_logs: Array<Record<string, unknown>>;
  body_measurements: Array<Record<string, unknown>>;
  nutrition_logs: Array<Record<string, unknown>>;
  nutrition_meals: Array<Record<string, unknown>>;
  nutrition_food_items: Array<Record<string, unknown>>;
  user_goals: Array<Record<string, unknown>>;
  milestones: Array<Record<string, unknown>>;
}

export interface DuovoltBackupFile {
  schema_version: string;
  app: 'DUOVOLT';
  exported_at: string;
  record_counts: Record<string, number>;
  data: BackupDataTables;
}

export type BackupValidationResult =
  | { valid: true; backup: DuovoltBackupFile }
  | { valid: false; error: 'file_too_large' | 'invalid_json' | 'unsupported_schema' };

const REQUIRED_TABLE_KEYS: Array<keyof BackupDataTables> = [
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

export function validateBackupPayload(
  rawText: string,
  byteLength: number
): BackupValidationResult {
  if (byteLength <= 0 || byteLength > MAX_BACKUP_BYTES) {
    return { valid: false, error: 'file_too_large' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, error: 'invalid_json' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'unsupported_schema' };
  }

  const candidate = parsed as Partial<DuovoltBackupFile>;
  if (
    candidate.app !== 'DUOVOLT' ||
    candidate.schema_version !== BACKUP_SCHEMA_VERSION ||
    !candidate.data ||
    typeof candidate.data !== 'object'
  ) {
    return { valid: false, error: 'unsupported_schema' };
  }

  const normalizedData = {} as BackupDataTables;
  for (const key of REQUIRED_TABLE_KEYS) {
    const arr = (candidate.data as unknown as Record<string, unknown>)[key];
    normalizedData[key] = Array.isArray(arr) ? (arr as Array<Record<string, unknown>>) : [];
  }

  return {
    valid: true,
    backup: {
      schema_version: BACKUP_SCHEMA_VERSION,
      app: 'DUOVOLT',
      exported_at: typeof candidate.exported_at === 'string' ? candidate.exported_at : '',
      record_counts:
        candidate.record_counts && typeof candidate.record_counts === 'object'
          ? candidate.record_counts
          : {},
      data: normalizedData,
    },
  };
}

/**
 * Remaps all primary keys and foreign keys in topological parent-to-child order
 * and strictly binds every row's user_id to the authenticated caller (AUD-006).
 */
export function remapBackupForUser(
  backup: DuovoltBackupFile,
  authenticatedUserId: string,
  idFactory: () => string = () => crypto.randomUUID()
): BackupDataTables {
  const idMap = new Map<string, string>();
  const mapPk = (oldId: unknown): string => {
    const key = typeof oldId === 'string' && oldId ? oldId : idFactory();
    const existing = idMap.get(key);
    if (existing) return existing;
    const fresh = idFactory();
    idMap.set(key, fresh);
    return fresh;
  };
  const mapFk = (oldId: unknown): string | null => {
    if (typeof oldId !== 'string' || !oldId) return null;
    return idMap.get(oldId) ?? null;
  };

  const d = backup.data;

  const custom_exercises = d.custom_exercises.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
  }));

  // In merge mode, restored splits default to is_active=false and drop source_template_key
  // to avoid unique index collisions (AUD-015)
  const workout_splits = d.workout_splits.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
    is_active: false,
    source_template_key: null,
  }));

  const split_days = d.split_days
    .map((r) => ({
      ...r,
      id: mapPk(r.id),
      user_id: authenticatedUserId,
      split_id: mapFk(r.split_id),
    }))
    .filter((r) => r.split_id !== null);

  const day_exercises = d.day_exercises
    .map((r) => ({
      ...r,
      id: mapPk(r.id),
      user_id: authenticatedUserId,
      split_day_id: mapFk(r.split_day_id),
      exercise_id: r.exercise_id ?? null,
      custom_exercise_id: mapFk(r.custom_exercise_id),
    }))
    .filter((r) => r.split_day_id !== null && (r.exercise_id != null || r.custom_exercise_id !== null));

  const workout_sessions = d.workout_sessions.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
    split_id: mapFk(r.split_id),
    split_day_id: mapFk(r.split_day_id),
  }));

  const workout_session_exercises = d.workout_session_exercises
    .map((r) => ({
      ...r,
      id: mapPk(r.id),
      user_id: authenticatedUserId,
      session_id: mapFk(r.session_id),
      exercise_id: r.exercise_id ?? null,
      custom_exercise_id: mapFk(r.custom_exercise_id),
    }))
    .filter((r) => r.session_id !== null);

  const exercise_sets = d.exercise_sets
    .map((r) => ({
      ...r,
      id: mapPk(r.id),
      user_id: authenticatedUserId,
      session_exercise_id: mapFk(r.session_exercise_id),
    }))
    .filter((r) => r.session_exercise_id !== null);

  const body_weight_logs = d.body_weight_logs.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
  }));

  const body_measurements = d.body_measurements.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
  }));

  const nutrition_logs = d.nutrition_logs.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
  }));

  const nutrition_meals = d.nutrition_meals
    .map((r) => ({
      ...r,
      id: mapPk(r.id),
      user_id: authenticatedUserId,
      nutrition_log_id: mapFk(r.nutrition_log_id),
    }))
    .filter((r) => r.nutrition_log_id !== null);

  const nutrition_food_items = d.nutrition_food_items
    .map((r) => ({
      ...r,
      id: mapPk(r.id),
      user_id: authenticatedUserId,
      meal_id: mapFk(r.meal_id),
    }))
    .filter((r) => r.meal_id !== null);

  const user_goals = d.user_goals.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
  }));

  const milestones = d.milestones.map((r) => ({
    ...r,
    id: mapPk(r.id),
    user_id: authenticatedUserId,
  }));

  return {
    custom_exercises,
    workout_splits,
    split_days,
    day_exercises,
    workout_sessions,
    workout_session_exercises,
    exercise_sets,
    body_weight_logs,
    body_measurements,
    nutrition_logs,
    nutrition_meals,
    nutrition_food_items,
    user_goals,
    milestones,
  };
}
