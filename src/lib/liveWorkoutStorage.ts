import type { ActiveWorkoutDraft } from '@/types/workout';

const KEY_PREFIX = 'duovolt_active_session_';

export function getDraftStorageKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

export function saveActiveWorkoutDraft(draft: ActiveWorkoutDraft): void {
  try {
    window.localStorage.setItem(getDraftStorageKey(draft.user_id), JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveWorkoutDraft(userId: string): ActiveWorkoutDraft | null {
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveWorkoutDraft>;
    if (
      !parsed ||
      typeof parsed.session_id !== 'string' ||
      parsed.user_id !== userId ||
      !Array.isArray(parsed.exercises)
    ) {
      return null;
    }
    return parsed as ActiveWorkoutDraft;
  } catch {
    return null;
  }
}

export function clearActiveWorkoutDraft(userId: string): void {
  try {
    window.localStorage.removeItem(getDraftStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}
