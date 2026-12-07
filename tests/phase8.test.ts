import { describe, expect, it } from 'vitest';
import {
  BACKUP_SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
  remapBackupForUser,
  validateBackupPayload,
  type DuovoltBackupFile,
} from '../src/lib/backupEngine';
import { buildCsvString, neutralizeCsvCell } from '../src/lib/dataExportEngine';

describe('Phase 8 — CSV Formula Neutralization & JSON Backup/Restore (AUD-006)', () => {
  it('neutralizes CSV formula injection payloads and adds UTF-8 BOM', () => {
    expect(neutralizeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"` );
    expect(neutralizeCsvCell('+1+1')).toBe("'+1+1");
    expect(neutralizeCsvCell('-2+3')).toBe("'-2+3");
    expect(neutralizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(neutralizeCsvCell('Normal Note')).toBe('Normal Note');

    const csv = buildCsvString(['Col1', 'Col2'], [['=HYPERLINK("http://evil")', 'Safe, text']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain('"Safe, text"');
  });

  it('rejects oversized (>10MB), invalid JSON, or unsupported schema backups', () => {
    expect(validateBackupPayload('{}', MAX_BACKUP_BYTES + 1)).toEqual({
      valid: false,
      error: 'file_too_large',
    });
    expect(validateBackupPayload('{not-json', 10)).toEqual({
      valid: false,
      error: 'invalid_json',
    });
    expect(
      validateBackupPayload(JSON.stringify({ app: 'OTHER', schema_version: '0.1' }), 40)
    ).toEqual({
      valid: false,
      error: 'unsupported_schema',
    });
  });

  it('overwrites user_id with authenticated caller and remaps parent/child UUIDs topologically', () => {
    const foreignUserId = '99999999-9999-9999-9999-999999999999';
    const authedUserId = '11111111-1111-1111-1111-111111111111';

    const backup: DuovoltBackupFile = {
      schema_version: BACKUP_SCHEMA_VERSION,
      app: 'DUOVOLT',
      exported_at: '2026-12-07T00:00:00Z',
      record_counts: {},
      data: {
        custom_exercises: [],
        workout_splits: [{ id: 'old-split-1', user_id: foreignUserId, name: 'Split A', is_active: true }],
        split_days: [{ id: 'old-day-1', user_id: foreignUserId, split_id: 'old-split-1', day_of_week: 0 }],
        day_exercises: [
          {
            id: 'old-de-1',
            user_id: foreignUserId,
            split_day_id: 'old-day-1',
            exercise_id: 'sys-ex-1',
            custom_exercise_id: null,
            prescribed_sets: 3,
          },
        ],
        workout_sessions: [{ id: 'old-sess-1', user_id: foreignUserId, split_id: 'old-split-1', split_day_id: 'old-day-1' }],
        workout_session_exercises: [{ id: 'old-se-1', user_id: foreignUserId, session_id: 'old-sess-1' }],
        exercise_sets: [{ id: 'old-set-1', user_id: foreignUserId, session_exercise_id: 'old-se-1', set_number: 1 }],
        body_weight_logs: [{ id: 'old-w-1', user_id: foreignUserId, logged_date: '2026-12-01', weight_kg: 80 }],
        body_measurements: [],
        nutrition_logs: [],
        nutrition_meals: [],
        nutrition_food_items: [],
        user_goals: [],
        milestones: [],
      },
    };

    let counter = 0;
    const remapped = remapBackupForUser(backup, authedUserId, () => `new-uuid-${++counter}`);

    // Ownership strictly overwritten to authedUserId
    expect(remapped.workout_splits[0].user_id).toBe(authedUserId);
    expect(remapped.body_weight_logs[0].user_id).toBe(authedUserId);

    // Primary keys replaced and FKs remapped consistently
    const newSplitId = remapped.workout_splits[0].id;
    const newDayId = remapped.split_days[0].id;
    const newSessId = remapped.workout_sessions[0].id;
    const newSeId = remapped.workout_session_exercises[0].id;

    expect(newSplitId).not.toBe('old-split-1');
    expect(remapped.split_days[0].split_id).toBe(newSplitId);
    expect(remapped.day_exercises[0].split_day_id).toBe(newDayId);
    expect(remapped.workout_sessions[0].split_id).toBe(newSplitId);
    expect(remapped.workout_session_exercises[0].session_id).toBe(newSessId);
    expect(remapped.exercise_sets[0].session_exercise_id).toBe(newSeId);
    // Restored split is non-active to avoid active-split unique index collision
    expect(remapped.workout_splits[0].is_active).toBe(false);
  });
});
