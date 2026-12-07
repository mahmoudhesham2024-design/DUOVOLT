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
