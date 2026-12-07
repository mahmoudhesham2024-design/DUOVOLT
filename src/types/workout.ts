export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'calves'
  | 'core'
  | 'full_body';

export type ExerciseType = 'compound' | 'isolation';

export type EquipmentType =
  | 'machine'
  | 'cable'
  | 'dumbbell'
  | 'barbell'
  | 'smith_machine'
  | 'bodyweight'
  | 'other';

export interface SystemExercise {
  id: string;
  slug: string;
  name_en: string;
  name_ar: string;
  muscle_group: MuscleGroup;
  exercise_type: ExerciseType;
  equipment: EquipmentType;
  movement_pattern: string;
  default_rest_seconds: number;
}

export interface CustomExercise {
  id: string;
  user_id: string;
  name: string;
  muscle_group: string;
  exercise_type: ExerciseType;
  equipment: string;
  movement_pattern: string;
  default_rest_seconds: number;
  notes: string | null;
}

export interface DayExercise {
  id: string;
  split_day_id: string;
  exercise_id: string | null;
  custom_exercise_id: string | null;
  prescribed_sets: number;
  target_reps_min: number | null;
  target_reps_max: number | null;
  target_weight_kg: number | null;
  rest_seconds: number | null;
  notes: string | null;
  sort_order: number;
  exercise?: SystemExercise | null;
  custom_exercise?: CustomExercise | null;
}

export interface SplitDay {
  id: string;
  split_id: string;
  day_of_week: number; // 0=Sunday .. 6=Saturday
  day_label: string;
  is_rest_day: boolean;
  sort_order: number;
  day_exercises: DayExercise[];
}

export interface WorkoutSplit {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  current_version: number;
  source_template_key: string | null;
  split_days: SplitDay[];
}

export interface PreviousPerformance {
  weight_kg: number;
  reps: number;
  session_date: string;
}

export interface ActiveSetDraft {
  id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  is_completed: boolean;
  completed_at: string | null;
}

export interface ActiveSessionExerciseDraft {
  id: string;
  exercise_id: string | null;
  custom_exercise_id: string | null;
  exercise_name_snapshot: string;
  prescribed_sets_snapshot: number;
  rest_seconds: number;
  is_skipped: boolean;
  sort_order: number;
  notes: string;
  previous?: PreviousPerformance | null;
  sets: ActiveSetDraft[];
}

export interface ActiveWorkoutDraft {
  session_id: string;
  user_id: string;
  split_id: string | null;
  split_version: number | null;
  split_day_id: string | null;
  title: string;
  session_date: string; // Local YYYY-MM-DD (AUD-005)
  status: 'in_progress' | 'paused';
  started_at: string;
  elapsed_seconds: number;
  last_tick_at: number;
  notes: string;
  exercises: ActiveSessionExerciseDraft[];
}

export interface WorkoutSummary {
  title: string;
  duration_seconds: number;
  completed_sets: number;
  total_volume: number;
  new_prs: Array<{ exercise_name: string; weight_kg: number; reps: number; estimated_1rm: number | null }>;
}

export interface WorkoutHistoryItem {
  id: string;
  title: string;
  session_date: string;
  duration_seconds: number;
  total_volume: number;
  status: string;
  exercise_count: number;
  completed_sets: number;
}
