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
