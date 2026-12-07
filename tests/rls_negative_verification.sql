-- ============================================================================
-- DUOVOLT Negative RLS, Anti-IDOR & Template Independence Verification Script
-- Run inside Supabase SQL Editor or psql; wraps in BEGIN ... ROLLBACK so zero
-- test data persists. Raises EXCEPTION immediately on any security failure.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_user_a UUID := '11111111-1111-1111-1111-111111111111';
  v_user_b UUID := '22222222-2222-2222-2222-222222222222';
  v_split_a UUID;
  v_split_b UUID;
  v_day_a UUID;
  v_already BOOLEAN;
  v_count INT;
  v_sets INT;
  v_blocked BOOLEAN;
BEGIN
  -- 1. Seed two synthetic auth.users (triggers handle_new_user)
  INSERT INTO auth.users (id, email, aud, role)
  VALUES
    (v_user_a, 'audit_user_a@duovolt.local', 'authenticated', 'authenticated'),
    (v_user_b, 'audit_user_b@duovolt.local', 'authenticated', 'authenticated');

  -- 2. Switch to User A and provision initial template
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_a::TEXT, 'role', 'authenticated')::TEXT, TRUE);
  SET LOCAL ROLE authenticated;

  SELECT split_id, already_provisioned INTO v_split_a, v_already
  FROM public.provision_initial_duovolt_template();

  IF v_split_a IS NULL OR v_already IS TRUE THEN
    RAISE EXCEPTION 'FAIL: User A initial provisioning failed';
  END IF;

  -- Verify exact 32 exercises and 70 sets (cleaned per AUD-016)
  SELECT COUNT(*), COALESCE(SUM(de.prescribed_sets), 0)
  INTO v_count, v_sets
  FROM public.day_exercises de
  JOIN public.split_days sd ON sd.id = de.split_day_id
  WHERE sd.split_id = v_split_a;

  IF v_count <> 32 THEN
    RAISE EXCEPTION 'FAIL: Expected 32 exercises in initial template, got %', v_count;
  END IF;

  IF v_sets <> 70 THEN
    RAISE EXCEPTION 'FAIL: Expected 70 prescribed sets in initial template, got %', v_sets;
  END IF;

  -- Verify idempotency
  SELECT split_id, already_provisioned INTO v_split_b, v_already
  FROM public.provision_initial_duovolt_template();
  IF v_split_b <> v_split_a OR v_already IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL: Template provisioning is not idempotent';
  END IF;

  SELECT id INTO v_day_a FROM public.split_days WHERE split_id = v_split_a AND day_of_week = 0;

  INSERT INTO public.body_weight_logs (user_id, logged_date, weight_kg)
  VALUES (v_user_a, CURRENT_DATE, 80.5);

  -- 3. Switch to User B: verify strict read isolation
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_b::TEXT, 'role', 'authenticated')::TEXT, TRUE);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_count FROM public.profiles WHERE id = v_user_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: User B could read User A profile!';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.workout_splits WHERE id = v_split_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: User B could read User A split!';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.body_weight_logs WHERE user_id = v_user_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: User B could read User A body_weight_logs!';
  END IF;

  -- 4. Negative Anti-IDOR test: cross-tenant FK injection into split_days
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.split_days (user_id, split_id, day_of_week, day_label, is_rest_day)
    VALUES (v_user_b, v_split_a, 0, 'HIJACK', FALSE);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: Cross-tenant FK injection into split_days was NOT blocked!';
  END IF;

  -- 5. Negative Anti-IDOR test: cross-tenant FK injection into day_exercises
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.day_exercises (user_id, split_day_id, exercise_id, prescribed_sets)
    SELECT v_user_b, v_day_a, id, 3 FROM public.exercises LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: Cross-tenant FK injection into day_exercises was NOT blocked!';
  END IF;

  -- 6. Verify independent template provisioning for User B
  SELECT split_id, already_provisioned INTO v_split_b, v_already
  FROM public.provision_initial_duovolt_template();
  IF v_split_b IS NULL OR v_split_b = v_split_a OR v_already IS TRUE THEN
    RAISE EXCEPTION 'FAIL: User B did not receive an independent split copy!';
  END IF;

  RAISE NOTICE 'ALL NEGATIVE RLS, ANTI-IDOR & TEMPLATE INDEPENDENCE CHECKS PASSED!';
END $$;

ROLLBACK;
