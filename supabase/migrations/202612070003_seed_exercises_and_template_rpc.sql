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
