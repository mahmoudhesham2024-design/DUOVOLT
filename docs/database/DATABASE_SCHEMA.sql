-- ============================================================================
-- DUOVOLT Migration 0001: Initial Normalized Schema (28 Tables)
-- Aligned with DATABASE_DESIGN.md v1.1 (AUD-001, AUD-002, AUD-003, AUD-005)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper trigger for updated_at columns
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- A. USER IDENTITY, PREFERENCES & GOALS (4 Tables)
-- ============================================================================

-- 1. profiles (PK = auth.users.id; RLS uses auth.uid() = id)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_path TEXT,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. user_preferences
CREATE TABLE public.user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ar')),
  weight_unit TEXT NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('kg', 'lb')),
  length_unit TEXT NOT NULL DEFAULT 'cm' CHECK (length_unit IN ('cm', 'in')),
  rest_auto_start BOOLEAN NOT NULL DEFAULT TRUE,
  ai_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. user_themes
CREATE TABLE public.user_themes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  theme_id TEXT NOT NULL DEFAULT 'neutral' CHECK (theme_id IN ('telemetry', 'atelier', 'neutral')),
  color_mode TEXT NOT NULL DEFAULT 'dark' CHECK (color_mode IN ('light', 'dark')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. user_goals
CREATE TABLE public.user_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_type TEXT NOT NULL CHECK (goal_type IN ('target_weight', 'weekly_workouts', 'strength', 'body_measurement', 'custom')),
  title TEXT NOT NULL,
  target_value NUMERIC(10, 2) CHECK (target_value IS NULL OR target_value >= 0),
  unit TEXT,
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- B. EXERCISE LIBRARY & WORKOUT SPLITS (6 Tables)
-- ============================================================================

-- 5. exercises (System curated read-only catalog)
CREATE TABLE public.exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  muscle_group TEXT NOT NULL CHECK (muscle_group IN ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'core', 'full_body')),
  exercise_type TEXT NOT NULL CHECK (exercise_type IN ('compound', 'isolation')),
  equipment TEXT NOT NULL CHECK (equipment IN ('machine', 'cable', 'dumbbell', 'barbell', 'smith_machine', 'bodyweight', 'other')),
  movement_pattern TEXT NOT NULL CHECK (movement_pattern IN ('horizontal_push', 'incline_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'hip_hinge', 'squat_press', 'knee_extension', 'knee_flexion', 'adduction', 'calf_raise', 'elbow_flexion', 'elbow_extension', 'lateral_raise', 'rear_delt', 'shrug', 'core')),
  default_rest_seconds INT NOT NULL DEFAULT 90 CHECK (default_rest_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. custom_exercises
CREATE TABLE public.custom_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  exercise_type TEXT NOT NULL DEFAULT 'isolation' CHECK (exercise_type IN ('compound', 'isolation')),
  equipment TEXT NOT NULL DEFAULT 'other',
  movement_pattern TEXT NOT NULL DEFAULT 'other',
  default_rest_seconds INT NOT NULL DEFAULT 90 CHECK (default_rest_seconds >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. workout_splits
CREATE TABLE public.workout_splits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  current_version INT NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  source_template_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX workout_splits_user_template_uidx
  ON public.workout_splits (user_id, source_template_key)
  WHERE source_template_key IS NOT NULL;

-- 8. split_versions
CREATE TABLE public.split_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  split_id UUID NOT NULL REFERENCES public.workout_splits(id) ON DELETE CASCADE,
  version_number INT NOT NULL CHECK (version_number >= 1),
  snapshot_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (split_id, version_number)
);

-- 9. split_days (day_of_week: 0 = Sunday ... 6 = Saturday)
CREATE TABLE public.split_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  split_id UUID NOT NULL REFERENCES public.workout_splits(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  day_label TEXT NOT NULL,
  is_rest_day BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (split_id, day_of_week)
);

-- 10. day_exercises (Strict XOR between exercise_id and custom_exercise_id)
CREATE TABLE public.day_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  split_day_id UUID NOT NULL REFERENCES public.split_days(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES public.exercises(id) ON DELETE RESTRICT,
  custom_exercise_id UUID REFERENCES public.custom_exercises(id) ON DELETE CASCADE,
  prescribed_sets INT NOT NULL CHECK (prescribed_sets > 0),
  target_reps_min INT CHECK (target_reps_min IS NULL OR target_reps_min > 0),
  target_reps_max INT CHECK (target_reps_max IS NULL OR (target_reps_min IS NOT NULL AND target_reps_max >= target_reps_min)),
  target_weight_kg NUMERIC(6, 2) CHECK (target_weight_kg IS NULL OR target_weight_kg >= 0),
  rest_seconds INT CHECK (rest_seconds IS NULL OR rest_seconds >= 0),
  notes TEXT,
  sort_order INT NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT day_exercises_exercise_xor CHECK (
    ((exercise_id IS NOT NULL)::INT + (custom_exercise_id IS NOT NULL)::INT) = 1
  )
);

-- ============================================================================
-- C. LIVE WORKOUTS & PERFORMANCE HISTORY (5 Tables)
-- ============================================================================

-- 11. workout_sessions (Includes local session_date DATE per AUD-005)
CREATE TABLE public.workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  split_id UUID REFERENCES public.workout_splits(id) ON DELETE SET NULL,
  split_version INT CHECK (split_version IS NULL OR split_version >= 1),
  split_day_id UUID REFERENCES public.split_days(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'paused', 'completed', 'cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INT NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  total_volume NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_volume >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. workout_session_exercises (Nullable FKs with ON DELETE SET NULL per AUD-005)
CREATE TABLE public.workout_session_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.workout_sessions(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  custom_exercise_id UUID REFERENCES public.custom_exercises(id) ON DELETE SET NULL,
  exercise_name_snapshot TEXT NOT NULL,
  prescribed_sets_snapshot INT NOT NULL DEFAULT 0 CHECK (prescribed_sets_snapshot >= 0),
  is_skipped BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. exercise_sets
CREATE TABLE public.exercise_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_exercise_id UUID NOT NULL REFERENCES public.workout_session_exercises(id) ON DELETE CASCADE,
  set_number INT NOT NULL CHECK (set_number > 0),
  weight_kg NUMERIC(6, 2) CHECK (weight_kg IS NULL OR weight_kg >= 0),
  reps INT CHECK (reps IS NULL OR reps >= 0),
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  rpe NUMERIC(3, 1) CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10)),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. personal_records (Nullable FKs with ON DELETE SET NULL per AUD-005)
CREATE TABLE public.personal_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  custom_exercise_id UUID REFERENCES public.custom_exercises(id) ON DELETE SET NULL,
  exercise_name_snapshot TEXT NOT NULL,
  max_weight_kg NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (max_weight_kg >= 0),
  best_reps INT NOT NULL DEFAULT 0 CHECK (best_reps >= 0),
  estimated_1rm_kg NUMERIC(7, 2) CHECK (estimated_1rm_kg IS NULL OR estimated_1rm_kg >= 0),
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  session_id UUID REFERENCES public.workout_sessions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. rest_timer_settings
CREATE TABLE public.rest_timer_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  default_rest_seconds INT NOT NULL DEFAULT 90 CHECK (default_rest_seconds >= 0),
  auto_start BOOLEAN NOT NULL DEFAULT TRUE,
  sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  browser_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  exercise_overrides_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- D. BODY COMPOSITION & PRIVATE PROGRESS PHOTOS (3 Tables)
-- ============================================================================

-- 16. body_weight_logs
CREATE TABLE public.body_weight_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  logged_date DATE NOT NULL,
  weight_kg NUMERIC(5, 2) NOT NULL CHECK (weight_kg > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. body_measurements
CREATE TABLE public.body_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  logged_date DATE NOT NULL,
  height_cm NUMERIC(5, 2) CHECK (height_cm IS NULL OR height_cm > 0),
  waist_cm NUMERIC(5, 2) CHECK (waist_cm IS NULL OR waist_cm > 0),
  chest_cm NUMERIC(5, 2) CHECK (chest_cm IS NULL OR chest_cm > 0),
  arms_cm NUMERIC(5, 2) CHECK (arms_cm IS NULL OR arms_cm > 0),
  thighs_cm NUMERIC(5, 2) CHECK (thighs_cm IS NULL OR thighs_cm > 0),
  hips_cm NUMERIC(5, 2) CHECK (hips_cm IS NULL OR hips_cm > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. progress_photos
CREATE TABLE public.progress_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('front', 'side', 'back', 'custom')),
  custom_label TEXT,
  photo_date DATE NOT NULL,
  linked_weight_kg NUMERIC(5, 2) CHECK (linked_weight_kg IS NULL OR linked_weight_kg > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- E. NUTRITION & CALORIE TRACKING (4 Tables)
-- ============================================================================

-- 19. nutrition_profiles
CREATE TABLE public.nutrition_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  age INT CHECK (age IS NULL OR (age BETWEEN 13 AND 120)),
  height_cm NUMERIC(5, 2) CHECK (height_cm IS NULL OR height_cm > 0),
  weight_kg NUMERIC(5, 2) CHECK (weight_kg IS NULL OR weight_kg > 0),
  sex TEXT NOT NULL DEFAULT 'unspecified' CHECK (sex IN ('male', 'female', 'unspecified')),
  activity_level TEXT NOT NULL DEFAULT 'moderately_active' CHECK (activity_level IN ('sedentary', 'lightly_active', 'moderately_active', 'very_active', 'extra_active')),
  goal TEXT NOT NULL DEFAULT 'maintain' CHECK (goal IN ('cut', 'maintain', 'bulk')),
  bmr_estimate NUMERIC(7, 1) CHECK (bmr_estimate IS NULL OR bmr_estimate >= 0),
  tdee_estimate NUMERIC(7, 1) CHECK (tdee_estimate IS NULL OR tdee_estimate >= 0),
  calorie_target NUMERIC(7, 1) CHECK (calorie_target IS NULL OR calorie_target >= 0),
  protein_target_g NUMERIC(6, 1) CHECK (protein_target_g IS NULL OR protein_target_g >= 0),
  carbs_target_g NUMERIC(6, 1) CHECK (carbs_target_g IS NULL OR carbs_target_g >= 0),
  fat_target_g NUMERIC(6, 1) CHECK (fat_target_g IS NULL OR fat_target_g >= 0),
  is_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. nutrition_logs (UNIQUE (user_id, log_date) per AUD-001)
CREATE TABLE public.nutrition_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  calorie_target NUMERIC(7, 1) CHECK (calorie_target IS NULL OR calorie_target >= 0),
  protein_target_g NUMERIC(6, 1) CHECK (protein_target_g IS NULL OR protein_target_g >= 0),
  carbs_target_g NUMERIC(6, 1) CHECK (carbs_target_g IS NULL OR carbs_target_g >= 0),
  fat_target_g NUMERIC(6, 1) CHECK (fat_target_g IS NULL OR fat_target_g >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, log_date)
);

-- 21. nutrition_meals
CREATE TABLE public.nutrition_meals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nutrition_log_id UUID NOT NULL REFERENCES public.nutrition_logs(id) ON DELETE CASCADE,
  meal_category TEXT NOT NULL CHECK (meal_category IN ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout')),
  sort_order INT NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. nutrition_food_items
CREATE TABLE public.nutrition_food_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  meal_id UUID NOT NULL REFERENCES public.nutrition_meals(id) ON DELETE CASCADE,
  food_name TEXT NOT NULL,
  quantity NUMERIC(8, 2) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'g',
  calories NUMERIC(7, 1) NOT NULL DEFAULT 0 CHECK (calories >= 0),
  protein_g NUMERIC(6, 1) NOT NULL DEFAULT 0 CHECK (protein_g >= 0),
  carbs_g NUMERIC(6, 1) NOT NULL DEFAULT 0 CHECK (carbs_g >= 0),
  fat_g NUMERIC(6, 1) NOT NULL DEFAULT 0 CHECK (fat_g >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- F. AI COACH, MILESTONES & NOTIFICATIONS (6 Tables — split per AUD-005)
-- ============================================================================

-- 23. ai_consents (UNIQUE (user_id) per AUD-002)
CREATE TABLE public.ai_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  ai_chat_consent BOOLEAN NOT NULL DEFAULT FALSE,
  allowed_data_scopes JSONB NOT NULL DEFAULT '[]'::JSONB,
  photo_analysis_consent BOOLEAN NOT NULL DEFAULT FALSE,
  consented_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. ai_conversations
CREATE TABLE public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Conversation',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ar')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. ai_messages
CREATE TABLE public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  context_summary JSONB,
  proposed_action_json JSONB,
  action_status TEXT NOT NULL DEFAULT 'none' CHECK (action_status IN ('none', 'pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. milestones (UNIQUE (user_id, milestone_key) per AUD-001)
CREATE TABLE public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  milestone_key TEXT NOT NULL,
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  UNIQUE (user_id, milestone_key)
);

-- 27. notification_preferences (Split per AUD-005)
CREATE TABLE public.notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_reminders BOOLEAN NOT NULL DEFAULT FALSE,
  rest_timer_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  weight_reminders BOOLEAN NOT NULL DEFAULT FALSE,
  measurement_reminders BOOLEAN NOT NULL DEFAULT FALSE,
  weekly_reports BOOLEAN NOT NULL DEFAULT FALSE,
  pr_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  milestone_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_time TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 28. notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  delivered_via TEXT NOT NULL DEFAULT 'in_app' CHECK (delivered_via IN ('in_app', 'browser')),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- G. COMPOSITE & FOREIGN KEY INDEXES (AUD-001)
-- ============================================================================

CREATE INDEX idx_user_goals_user_status ON public.user_goals (user_id, status);
CREATE INDEX idx_custom_exercises_user ON public.custom_exercises (user_id);
CREATE INDEX idx_workout_splits_user_active ON public.workout_splits (user_id, is_active);
CREATE INDEX idx_split_days_split_order ON public.split_days (split_id, sort_order);
CREATE INDEX idx_day_exercises_day_order ON public.day_exercises (split_day_id, sort_order);
CREATE INDEX idx_workout_sessions_user_date ON public.workout_sessions (user_id, session_date DESC);
CREATE INDEX idx_workout_sessions_user_status ON public.workout_sessions (user_id, status);
CREATE INDEX idx_session_exercises_session ON public.workout_session_exercises (session_id, sort_order);
CREATE INDEX idx_exercise_sets_session_ex ON public.exercise_sets (session_exercise_id, set_number);
CREATE INDEX idx_personal_records_user ON public.personal_records (user_id, exercise_id, custom_exercise_id);
CREATE INDEX idx_body_weight_user_date ON public.body_weight_logs (user_id, logged_date DESC);
CREATE INDEX idx_body_meas_user_date ON public.body_measurements (user_id, logged_date DESC);
CREATE INDEX idx_progress_photos_user_date ON public.progress_photos (user_id, photo_date DESC);
CREATE INDEX idx_nutrition_logs_user_date ON public.nutrition_logs (user_id, log_date DESC);
CREATE INDEX idx_nutrition_meals_log ON public.nutrition_meals (nutrition_log_id, sort_order);
CREATE INDEX idx_nutrition_food_items_meal ON public.nutrition_food_items (meal_id);
CREATE INDEX idx_ai_conversations_user_updated ON public.ai_conversations (user_id, updated_at DESC);
CREATE INDEX idx_ai_messages_user_created ON public.ai_messages (user_id, created_at DESC);
CREATE INDEX idx_ai_messages_conv_created ON public.ai_messages (conversation_id, created_at ASC);
CREATE INDEX idx_notifications_user_created ON public.notifications (user_id, created_at DESC);

-- ============================================================================
-- H. UPDATED_AT TRIGGERS & NEW USER BOOTSTRAP TRIGGER
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'profiles', 'user_preferences', 'user_themes', 'user_goals',
      'custom_exercises', 'workout_splits', 'split_days', 'day_exercises',
      'workout_sessions', 'workout_session_exercises', 'exercise_sets',
      'personal_records', 'rest_timer_settings', 'body_weight_logs',
      'body_measurements', 'progress_photos', 'nutrition_profiles',
      'nutrition_logs', 'nutrition_meals', 'nutrition_food_items',
      'ai_consents', 'ai_conversations', 'notification_preferences'
    ])
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Automatically initialize private default rows when a new user registers
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'display_name', ''))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_themes (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.rest_timer_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.ai_consents (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
-- ============================================================================
-- DUOVOLT Migration 0002: Strict Row Level Security (RLS) & Private Storage
-- Aligned with AUD-001 (profiles auth.uid() = id + parent-row WITH CHECK anti-IDOR)
-- and AUD-002 (private buckets, MIME allowlist blocking SVG, size caps, bucket_id check)
-- ============================================================================

-- 1. Enable & FORCE RLS on all 28 tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'profiles', 'user_preferences', 'user_themes', 'user_goals',
      'exercises', 'custom_exercises', 'workout_splits', 'split_versions',
      'split_days', 'day_exercises', 'workout_sessions',
      'workout_session_exercises', 'exercise_sets', 'personal_records',
      'rest_timer_settings', 'body_weight_logs', 'body_measurements',
      'progress_photos', 'nutrition_profiles', 'nutrition_logs',
      'nutrition_meals', 'nutrition_food_items', 'ai_consents',
      'ai_conversations', 'ai_messages', 'milestones',
      'notification_preferences', 'notifications'
    ])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- ============================================================================
-- 2. PROFILES RLS (Strictly auth.uid() = id per AUD-001)
-- ============================================================================

CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY profiles_delete_own ON public.profiles
  FOR DELETE TO authenticated
  USING (auth.uid() = id);

-- ============================================================================
-- 3. SYSTEM EXERCISES CATALOG (Read-only for authenticated users)
-- ============================================================================

CREATE POLICY exercises_select_authenticated ON public.exercises
  FOR SELECT TO authenticated
  USING (TRUE);

-- ============================================================================
-- 4. ROOT USER-OWNED TABLES (Standard auth.uid() = user_id)
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'user_preferences', 'user_themes', 'user_goals',
      'custom_exercises', 'workout_splits', 'rest_timer_settings',
      'body_weight_logs', 'body_measurements', 'progress_photos',
      'nutrition_profiles', 'nutrition_logs', 'ai_consents',
      'ai_conversations', 'milestones', 'notification_preferences',
      'notifications'
    ])
  LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (auth.uid() = user_id);',
      tbl || '_select_own', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);',
      tbl || '_insert_own', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
      tbl || '_update_own', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (auth.uid() = user_id);',
      tbl || '_delete_own', tbl
    );
  END LOOP;
END $$;

-- ============================================================================
-- 5. CHILD TABLES WITH PARENT-ROW OWNERSHIP ANTI-IDOR ENFORCEMENT (AUD-001)
-- ============================================================================

-- split_versions -> parent: workout_splits
CREATE POLICY split_versions_select_own ON public.split_versions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY split_versions_insert_own ON public.split_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_splits s
      WHERE s.id = split_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY split_versions_update_own ON public.split_versions
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_splits s
      WHERE s.id = split_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY split_versions_delete_own ON public.split_versions
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- split_days -> parent: workout_splits
CREATE POLICY split_days_select_own ON public.split_days
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY split_days_insert_own ON public.split_days
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_splits s
      WHERE s.id = split_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY split_days_update_own ON public.split_days
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_splits s
      WHERE s.id = split_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY split_days_delete_own ON public.split_days
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- day_exercises -> parent: split_days (+ custom_exercises if set)
CREATE POLICY day_exercises_select_own ON public.day_exercises
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY day_exercises_insert_own ON public.day_exercises
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.split_days d
      WHERE d.id = split_day_id AND d.user_id = auth.uid()
    )
    AND (
      custom_exercise_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.custom_exercises ce
        WHERE ce.id = custom_exercise_id AND ce.user_id = auth.uid()
      )
    )
  );
CREATE POLICY day_exercises_update_own ON public.day_exercises
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.split_days d
      WHERE d.id = split_day_id AND d.user_id = auth.uid()
    )
    AND (
      custom_exercise_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.custom_exercises ce
        WHERE ce.id = custom_exercise_id AND ce.user_id = auth.uid()
      )
    )
  );
CREATE POLICY day_exercises_delete_own ON public.day_exercises
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- workout_sessions -> optional parents: workout_splits, split_days
CREATE POLICY workout_sessions_select_own ON public.workout_sessions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY workout_sessions_insert_own ON public.workout_sessions
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (
      split_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.workout_splits s
        WHERE s.id = split_id AND s.user_id = auth.uid()
      )
    )
    AND (
      split_day_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.split_days d
        WHERE d.id = split_day_id AND d.user_id = auth.uid()
      )
    )
  );
CREATE POLICY workout_sessions_update_own ON public.workout_sessions
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND (
      split_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.workout_splits s
        WHERE s.id = split_id AND s.user_id = auth.uid()
      )
    )
    AND (
      split_day_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.split_days d
        WHERE d.id = split_day_id AND d.user_id = auth.uid()
      )
    )
  );
CREATE POLICY workout_sessions_delete_own ON public.workout_sessions
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- workout_session_exercises -> parent: workout_sessions (+ optional custom_exercises)
CREATE POLICY session_exercises_select_own ON public.workout_session_exercises
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY session_exercises_insert_own ON public.workout_session_exercises
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = auth.uid()
    )
    AND (
      custom_exercise_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.custom_exercises ce
        WHERE ce.id = custom_exercise_id AND ce.user_id = auth.uid()
      )
    )
  );
CREATE POLICY session_exercises_update_own ON public.workout_session_exercises
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = auth.uid()
    )
    AND (
      custom_exercise_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.custom_exercises ce
        WHERE ce.id = custom_exercise_id AND ce.user_id = auth.uid()
      )
    )
  );
CREATE POLICY session_exercises_delete_own ON public.workout_session_exercises
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- exercise_sets -> parent: workout_session_exercises
CREATE POLICY exercise_sets_select_own ON public.exercise_sets
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY exercise_sets_insert_own ON public.exercise_sets
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_session_exercises wse
      WHERE wse.id = session_exercise_id AND wse.user_id = auth.uid()
    )
  );
CREATE POLICY exercise_sets_update_own ON public.exercise_sets
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_session_exercises wse
      WHERE wse.id = session_exercise_id AND wse.user_id = auth.uid()
    )
  );
CREATE POLICY exercise_sets_delete_own ON public.exercise_sets
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- personal_records -> optional parents: custom_exercises, workout_sessions
CREATE POLICY personal_records_select_own ON public.personal_records
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY personal_records_insert_own ON public.personal_records
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (
      custom_exercise_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.custom_exercises ce
        WHERE ce.id = custom_exercise_id AND ce.user_id = auth.uid()
      )
    )
    AND (
      session_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.workout_sessions ws
        WHERE ws.id = session_id AND ws.user_id = auth.uid()
      )
    )
  );
CREATE POLICY personal_records_update_own ON public.personal_records
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND (
      custom_exercise_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.custom_exercises ce
        WHERE ce.id = custom_exercise_id AND ce.user_id = auth.uid()
      )
    )
    AND (
      session_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.workout_sessions ws
        WHERE ws.id = session_id AND ws.user_id = auth.uid()
      )
    )
  );
CREATE POLICY personal_records_delete_own ON public.personal_records
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- nutrition_meals -> parent: nutrition_logs
CREATE POLICY nutrition_meals_select_own ON public.nutrition_meals
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY nutrition_meals_insert_own ON public.nutrition_meals
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.nutrition_logs nl
      WHERE nl.id = nutrition_log_id AND nl.user_id = auth.uid()
    )
  );
CREATE POLICY nutrition_meals_update_own ON public.nutrition_meals
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.nutrition_logs nl
      WHERE nl.id = nutrition_log_id AND nl.user_id = auth.uid()
    )
  );
CREATE POLICY nutrition_meals_delete_own ON public.nutrition_meals
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- nutrition_food_items -> parent: nutrition_meals
CREATE POLICY nutrition_food_items_select_own ON public.nutrition_food_items
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY nutrition_food_items_insert_own ON public.nutrition_food_items
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.nutrition_meals nm
      WHERE nm.id = meal_id AND nm.user_id = auth.uid()
    )
  );
CREATE POLICY nutrition_food_items_update_own ON public.nutrition_food_items
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.nutrition_meals nm
      WHERE nm.id = meal_id AND nm.user_id = auth.uid()
    )
  );
CREATE POLICY nutrition_food_items_delete_own ON public.nutrition_food_items
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ai_messages -> parent: ai_conversations
CREATE POLICY ai_messages_select_own ON public.ai_messages
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY ai_messages_insert_own ON public.ai_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations ac
      WHERE ac.id = conversation_id AND ac.user_id = auth.uid()
    )
  );
CREATE POLICY ai_messages_update_own ON public.ai_messages
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations ac
      WHERE ac.id = conversation_id AND ac.user_id = auth.uid()
    )
  );
CREATE POLICY ai_messages_delete_own ON public.ai_messages
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ============================================================================
-- 6. PRIVATE STORAGE BUCKETS & POLICIES (AUD-002: Strictly block SVG)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', FALSE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('progress-photos', 'progress-photos', FALSE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY duovolt_storage_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('avatars', 'progress-photos')
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

CREATE POLICY duovolt_storage_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('avatars', 'progress-photos')
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

CREATE POLICY duovolt_storage_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('avatars', 'progress-photos')
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  )
  WITH CHECK (
    bucket_id IN ('avatars', 'progress-photos')
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

CREATE POLICY duovolt_storage_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('avatars', 'progress-photos')
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );
-- ============================================================================
-- DUOVOLT Migration 0003: Curated Exercise Catalog & Initial Template RPC
-- Aligned with AUD-003 (VOLATILE SECURITY INVOKER + Idempotency)
-- and AUD-015 (Deactivate existing active splits + full days/exercises snapshot)
-- Exact Schedule: 5 training days, 2 rest days, 32 exercises, 70 prescribed sets
-- ============================================================================

INSERT INTO public.exercises (slug, name_en, name_ar, muscle_group, exercise_type, equipment, movement_pattern, default_rest_seconds)
VALUES
  ('machine-incline-press', 'Machine Incline Press', 'ضغط صدر علوي على الجهاز', 'chest', 'compound', 'machine', 'incline_push', 120),
  ('cable-y-raises', 'Cable Y-Raises', 'رفرفة Y بالكابل', 'shoulders', 'isolation', 'cable', 'lateral_raise', 75),
  ('w-grip-lat-pulldown', 'W.Grip Lat Pulldown', 'سحب علوي قبضة واسعة', 'back', 'compound', 'cable', 'vertical_pull', 120),
  ('kelso-shrugs', 'Kelso-Shrugs', 'ترابيس كيلسو (Kelso-Shrugs)', 'back', 'isolation', 'machine', 'shrug', 90),
  ('chest-fly', 'Chest Fly', 'تفتيح صدر على الجهاز', 'chest', 'isolation', 'machine', 'horizontal_push', 90),
  ('sa-lat-pullover', 'SA.Lat Pullover', 'بول أوفر مجنص ذراع واحدة', 'back', 'isolation', 'cable', 'vertical_pull', 75),
  ('reverse-curl', 'Reverse Curl', 'مرجحة بايسبس قبضة عكسية', 'forearms', 'isolation', 'cable', 'elbow_flexion', 60),
  ('leg-press', 'Leg Press', 'دفع أرجل (Leg Press)', 'quads', 'compound', 'machine', 'squat_press', 150),
  ('db-rdls', 'DB RDLs', 'رفعة رومانية بالدمبل', 'hamstrings', 'compound', 'dumbbell', 'hip_hinge', 150),
  ('leg-extension', 'Leg Extension', 'رفرفة أمامي أرجل', 'quads', 'isolation', 'machine', 'knee_extension', 90),
  ('leg-adduction', 'Leg Adduction', 'ضم أفخاذ داخلي', 'adductors', 'isolation', 'machine', 'adduction', 75),
  ('lying-leg-curl', 'Lying Leg Curl', 'سحب خلفي أرجل استلقاء', 'hamstrings', 'isolation', 'machine', 'knee_flexion', 90),
  ('smith-calf-raises', 'Smith Calf-Raises', 'سمانة على جهاز السميث', 'calves', 'isolation', 'smith_machine', 'calf_raise', 75),
  ('shoulder-press', 'Shoulder Press', 'ضغط أكتاف علوي', 'shoulders', 'compound', 'machine', 'vertical_push', 120),
  ('db-lateral-raises', 'DB Lateral Raises', 'رفرفة جانبي بالدمبل', 'shoulders', 'isolation', 'dumbbell', 'lateral_raise', 75),
  ('sa-reverse-fly', 'SA.Reverse Fly', 'تفتيح كتف خلفي ذراع واحدة', 'shoulders', 'isolation', 'cable', 'rear_delt', 75),
  ('triceps-pushdown', 'Triceps Pushdown', 'دفع ترايسبس بالكابل', 'triceps', 'isolation', 'cable', 'elbow_extension', 75),
  ('preacher-curl', 'Preacher Curl', 'بايسبس على بنش بريتشر', 'biceps', 'isolation', 'machine', 'elbow_flexion', 75),
  ('sa-triceps-overhead', 'SA.Triceps Overhead', 'ترايسبس فوق الرأس ذراع واحدة', 'triceps', 'isolation', 'cable', 'elbow_extension', 75),
  ('db-flat-press', 'DB Flat Press', 'ضغط صدر مستوي بالدمبل', 'chest', 'compound', 'dumbbell', 'horizontal_push', 120),
  ('w-grip-seated-row', 'W.Grip Seated-Row', 'تجديف جالس قبضة واسعة', 'back', 'compound', 'cable', 'horizontal_pull', 120),
  ('cable-incline-fly', 'Cable Incline Fly', 'تفتيح صدر علوي بالكابل', 'chest', 'isolation', 'cable', 'incline_push', 90),
  ('iliac-cable-row', 'Iliac Cable Row', 'سحب كابل للمجنص السفلي (Iliac)', 'back', 'isolation', 'cable', 'horizontal_pull', 90),
  ('cable-lateral-raises', 'Cable Lateral Raises', 'رفرفة جانبي بالكابل', 'shoulders', 'isolation', 'cable', 'lateral_raise', 75),
  ('db-seated-curl', 'DB Seated Curl', 'بايسبس جالس بالدمبل', 'biceps', 'isolation', 'dumbbell', 'elbow_flexion', 75),
  ('sa-triceps-pushdown', 'SA.Triceps Pushdown', 'دفع ترايسبس ذراع واحدة بالكابل', 'triceps', 'isolation', 'cable', 'elbow_extension', 75),
  ('db-hummer-curl', 'DB Hummer Curl', 'بايسبس همر بالدمبل', 'biceps', 'isolation', 'dumbbell', 'elbow_flexion', 75),
  ('barbell-bench-press', 'Barbell Bench Press', 'ضغط صدر مستوي بالبار', 'chest', 'compound', 'barbell', 'horizontal_push', 150),
  ('barbell-back-squat', 'Barbell Back Squat', 'سكوات خلفي بالبار', 'quads', 'compound', 'barbell', 'squat_press', 180),
  ('pull-ups', 'Pull-Ups', 'عقلة', 'back', 'compound', 'bodyweight', 'vertical_pull', 120),
  ('cable-crunch', 'Cable Crunch', 'بطن بالكابل', 'core', 'isolation', 'cable', 'core', 60)
ON CONFLICT (slug) DO NOTHING;

-- Partial unique index guaranteeing at most one active split per user (AUD-015)
CREATE UNIQUE INDEX IF NOT EXISTS workout_splits_one_active_per_user_uidx
  ON public.workout_splits (user_id)
  WHERE is_active = TRUE;

CREATE OR REPLACE FUNCTION public.provision_initial_duovolt_template()
RETURNS TABLE (
  split_id UUID,
  already_provisioned BOOLEAN
)
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_split_id UUID;
  v_split_id UUID;
  v_d1 UUID;
  v_d2 UUID;
  v_d3 UUID;
  v_d4 UUID;
  v_d5 UUID;
  v_snapshot JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to provision workout template.';
  END IF;

  -- Idempotency check (AUD-003)
  SELECT ws.id INTO v_existing_split_id
  FROM public.workout_splits ws
  WHERE ws.user_id = v_user_id
    AND ws.source_template_key = 'duovolt_initial_v1'
  LIMIT 1;

  IF v_existing_split_id IS NOT NULL THEN
    RETURN QUERY SELECT v_existing_split_id, TRUE;
    RETURN;
  END IF;

  -- Deactivate any existing active split for this user first (AUD-015)
  UPDATE public.workout_splits
  SET is_active = FALSE
  WHERE user_id = v_user_id AND is_active = TRUE;

  -- Create independent user-owned split
  INSERT INTO public.workout_splits (
    user_id, name, description, is_active, current_version, source_template_key
  )
  VALUES (
    v_user_id,
    'DUOVOLT 5-Day Split',
    'Structured 5-day training split (32 exercises, 70 prescribed sets, 2 rest days). Fully private and independently editable.',
    TRUE,
    1,
    'duovolt_initial_v1'
  )
  RETURNING id INTO v_split_id;

  -- Create 7 weekly days (0=Sunday .. 6=Saturday)
  INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day, sort_order)
  VALUES (v_user_id, v_split_id, 0, 'D1', FALSE, 0) RETURNING id INTO v_d1;

  INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day, sort_order)
  VALUES (v_user_id, v_split_id, 1, 'D2', FALSE, 1) RETURNING id INTO v_d2;

  INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day, sort_order)
  VALUES (v_user_id, v_split_id, 2, 'D3', FALSE, 2) RETURNING id INTO v_d3;

  INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day, sort_order)
  VALUES (v_user_id, v_split_id, 3, 'REST', TRUE, 3);

  INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day, sort_order)
  VALUES (v_user_id, v_split_id, 4, 'D4', FALSE, 4) RETURNING id INTO v_d4;

  INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day, sort_order)
  VALUES (v_user_id, v_split_id, 5, 'D5', FALSE, 5) RETURNING id INTO v_d5;

  INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day, sort_order)
  VALUES (v_user_id, v_split_id, 6, 'REST', TRUE, 6);

  -- Insert exact 32 exercises / 70 sets with NULL target reps & weights
  INSERT INTO public.day_exercises (user_id, split_day_id, exercise_id, prescribed_sets, sort_order)
  SELECT v_user_id, t.day_id, e.id, t.sets, t.ord
  FROM (
    VALUES
      -- Sunday — D1 (7 exercises, 15 sets)
      (v_d1, 'machine-incline-press', 3, 1),
      (v_d1, 'cable-y-raises', 2, 2),
      (v_d1, 'w-grip-lat-pulldown', 3, 3),
      (v_d1, 'kelso-shrugs', 2, 4),
      (v_d1, 'chest-fly', 2, 5),
      (v_d1, 'sa-lat-pullover', 2, 6),
      (v_d1, 'reverse-curl', 1, 7),
      -- Monday — D2 (6 exercises, 12 sets)
      (v_d2, 'leg-press', 2, 1),
      (v_d2, 'db-rdls', 2, 2),
      (v_d2, 'leg-extension', 2, 3),
      (v_d2, 'leg-adduction', 2, 4),
      (v_d2, 'lying-leg-curl', 2, 5),
      (v_d2, 'smith-calf-raises', 2, 6),
      -- Tuesday — D3 (7 exercises, 15 sets)
      (v_d3, 'shoulder-press', 1, 1),
      (v_d3, 'db-lateral-raises', 3, 2),
      (v_d3, 'sa-reverse-fly', 2, 3),
      (v_d3, 'triceps-pushdown', 3, 4),
      (v_d3, 'preacher-curl', 3, 5),
      (v_d3, 'sa-triceps-overhead', 2, 6),
      (v_d3, 'reverse-curl', 1, 7),
      -- Thursday — D4 (6 exercises, 14 sets)
      (v_d4, 'db-flat-press', 2, 1),
      (v_d4, 'w-grip-seated-row', 3, 2),
      (v_d4, 'cable-incline-fly', 3, 3),
      (v_d4, 'iliac-cable-row', 2, 4),
      (v_d4, 'leg-adduction', 2, 5),
      (v_d4, 'leg-extension', 2, 6),
      -- Friday — D5 (6 exercises, 14 sets)
      (v_d5, 'shoulder-press', 1, 1),
      (v_d5, 'cable-lateral-raises', 3, 2),
      (v_d5, 'db-seated-curl', 3, 3),
      (v_d5, 'sa-triceps-pushdown', 3, 4),
      (v_d5, 'db-hummer-curl', 2, 5),
      (v_d5, 'lying-leg-curl', 2, 6)
  ) AS t(day_id, slug, sets, ord)
  JOIN public.exercises e ON e.slug = t.slug;

  -- Build full days + exercises immutable snapshot (AUD-015)
  SELECT jsonb_build_object(
    'template_key', 'duovolt_initial_v1',
    'total_exercises', 32,
    'total_sets', 70,
    'provisioned_at', NOW(),
    'days', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'day_of_week', sd.day_of_week,
          'day_label', sd.day_label,
          'is_rest_day', sd.is_rest_day,
          'exercises', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'exercise_id', de.exercise_id,
                'slug', ex.slug,
                'name_en', ex.name_en,
                'prescribed_sets', de.prescribed_sets,
                'sort_order', de.sort_order
              ) ORDER BY de.sort_order
            )
            FROM public.day_exercises de
            JOIN public.exercises ex ON ex.id = de.exercise_id
            WHERE de.split_day_id = sd.id
          ), '[]'::JSONB)
        ) ORDER BY sd.sort_order
      )
      FROM public.split_days sd
      WHERE sd.split_id = v_split_id
    ), '[]'::JSONB)
  ) INTO v_snapshot;

  INSERT INTO public.split_versions (user_id, split_id, version_number, snapshot_json)
  VALUES (v_user_id, v_split_id, 1, v_snapshot);

  UPDATE public.profiles
  SET onboarding_completed = TRUE
  WHERE id = v_user_id;

  RETURN QUERY SELECT v_split_id, FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.provision_initial_duovolt_template() TO authenticated;
