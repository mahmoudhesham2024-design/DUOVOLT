# DUOVOLT — Database Architecture & Security Design

**Database Engine:** PostgreSQL 15+ (Supabase Managed)  
**Version:** 1.1 (Phase 0 Audit Revision)  
**Status:** REVISED — PENDING AUDITOR SIGN-OFF  
**Security Model:** Strict Row Level Security (RLS) enabled and forced on 100% of tables and Storage buckets.

---

## 1. Entity Groups & Tables (28 Normalized Tables)

### A. User Identity, Preferences & Goals
1. `profiles` — Primary key `id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` (`display_name`, `avatar_path`, `onboarding_completed`, `created_at`, `updated_at`).
2. `user_preferences` — `user_id UUID UNIQUE`, `language` (`en`/`ar`), `weight_unit` (`kg`/`lb`), `length_unit` (`cm`/`in`), `rest_auto_start`, `ai_enabled`.
3. `user_themes` — `user_id UUID UNIQUE`, `theme_id` (`telemetry`/`atelier`/`neutral`), `color_mode` (`light`/`dark`).
4. `user_goals` — `user_id`, `goal_type`, `target_value` (`CHECK >= 0`), `unit`, `target_date`, `status`.

### B. Exercise Library & Workout Splits
5. `exercises` — System-wide read-only curated catalog (`slug UNIQUE`, `name_en`, `name_ar`, `muscle_group`, `exercise_type`, `equipment`, `movement_pattern`, `default_rest_seconds CHECK >= 0`).
6. `custom_exercises` — User-owned custom exercises (`user_id`, `name`, `muscle_group`, `exercise_type`, `equipment`, `movement_pattern`, `default_rest_seconds CHECK >= 0`).
7. `workout_splits` — `user_id`, `name`, `description`, `is_active`, `current_version CHECK >= 1`, `source_template_key` (nullable; partial unique index on `(user_id, source_template_key) WHERE source_template_key IS NOT NULL` for template idempotency).
8. `split_versions` — `user_id`, `split_id`, `version_number CHECK >= 1`, `snapshot_json JSONB`, `UNIQUE (split_id, version_number)`.
9. `split_days` — `user_id`, `split_id`, `day_of_week CHECK (day_of_week BETWEEN 0 AND 6)`, `day_label`, `is_rest_day`, `sort_order CHECK >= 0`, `UNIQUE (split_id, day_of_week)`.
10. `day_exercises` — `user_id`, `split_day_id`, `exercise_id` (nullable FK), `custom_exercise_id` (nullable FK), `prescribed_sets CHECK (prescribed_sets > 0)`, `target_reps_min CHECK (target_reps_min > 0)`, `target_reps_max CHECK (target_reps_max >= target_reps_min)`, `target_weight_kg CHECK (target_weight_kg >= 0)`, `rest_seconds CHECK (rest_seconds >= 0)`, `notes`, `sort_order CHECK >= 0`.
    - **Mandatory XOR Constraint (`AUD-001`):** `CHECK ((exercise_id IS NOT NULL)::int + (custom_exercise_id IS NOT NULL)::int = 1)`.

### C. Live Workouts & Performance History
11. `workout_sessions` — `user_id`, `split_id` (`ON DELETE SET NULL`), `split_version`, `split_day_id` (`ON DELETE SET NULL`), `title`, `session_date DATE NOT NULL` *(local user calendar date for streak/calendar accuracy — `AUD-005`)*, `status` (`in_progress`/`paused`/`completed`/`cancelled`), `started_at`, `ended_at`, `duration_seconds CHECK >= 0`, `total_volume CHECK >= 0`, `notes`.
12. `workout_session_exercises` — `user_id`, `session_id`, `exercise_id UUID NULL REFERENCES exercises(id) ON DELETE SET NULL`, `custom_exercise_id UUID NULL REFERENCES custom_exercises(id) ON DELETE SET NULL` (`AUD-005`), `exercise_name_snapshot TEXT NOT NULL`, `prescribed_sets_snapshot INT CHECK >= 0`, `is_skipped`, `sort_order CHECK >= 0`, `notes`.
13. `exercise_sets` — `user_id`, `session_exercise_id`, `set_number CHECK > 0`, `weight_kg NUMERIC(6,2) CHECK >= 0`, `reps INT CHECK >= 0`, `is_completed`, `completed_at`, `rpe NUMERIC(3,1) CHECK (rpe BETWEEN 1 AND 10)`, `notes`.
14. `personal_records` — `user_id`, `exercise_id UUID NULL REFERENCES exercises(id) ON DELETE SET NULL`, `custom_exercise_id UUID NULL REFERENCES custom_exercises(id) ON DELETE SET NULL` (`AUD-005`), `exercise_name_snapshot TEXT NOT NULL`, `max_weight_kg CHECK >= 0`, `best_reps CHECK >= 0`, `estimated_1rm_kg CHECK >= 0`, `achieved_at`, `session_id REFERENCES workout_sessions(id) ON DELETE SET NULL`.
    - **PR Recalculation Policy (`AUD-005`):** Whenever a historical `exercise_sets` row is updated or deleted (or a session is cancelled/deleted), the service/trigger recomputes `personal_records` for that `(user_id, exercise_id/custom_exercise_id)` from all remaining `completed` sets in `completed` sessions, deleting the PR row if no qualifying sets remain.
15. `rest_timer_settings` — `user_id UNIQUE`, `default_rest_seconds CHECK >= 0`, `auto_start`, `sound_enabled`, `browser_notifications_enabled`, `exercise_overrides_json JSONB`.

### D. Body Composition & Private Progress Photos
16. `body_weight_logs` — `user_id`, `logged_date DATE NOT NULL`, `weight_kg NUMERIC(5,2) CHECK (weight_kg > 0)`, `notes`.
17. `body_measurements` — `user_id`, `logged_date DATE NOT NULL`, `height_cm CHECK > 0`, `waist_cm CHECK > 0`, `chest_cm CHECK > 0`, `arms_cm CHECK > 0`, `thighs_cm CHECK > 0`, `hips_cm CHECK > 0`, `notes`.
18. `progress_photos` — `user_id`, `storage_path TEXT NOT NULL`, `category` (`front`/`side`/`back`/`custom`), `custom_label`, `photo_date DATE NOT NULL`, `linked_weight_kg CHECK > 0`, `notes`.

### E. Nutrition & Calorie Tracking
19. `nutrition_profiles` — `user_id UNIQUE`, `age CHECK (age BETWEEN 13 AND 120)`, `height_cm CHECK > 0`, `weight_kg CHECK > 0`, `sex` (`male`/`female`/`unspecified`), `activity_level`, `goal` (`cut`/`maintain`/`bulk`), `bmr_estimate CHECK >= 0`, `tdee_estimate CHECK >= 0`, `calorie_target CHECK >= 0`, `protein_target_g CHECK >= 0`, `carbs_target_g CHECK >= 0`, `fat_target_g CHECK >= 0`, `is_manual_override BOOLEAN`.
20. `nutrition_logs` — `user_id`, `log_date DATE NOT NULL`, `calorie_target CHECK >= 0`, `protein_target_g CHECK >= 0`, `carbs_target_g CHECK >= 0`, `fat_target_g CHECK >= 0`, `UNIQUE (user_id, log_date)` (`AUD-001`).
21. `nutrition_meals` — `user_id`, `nutrition_log_id`, `meal_category` (`breakfast`/`lunch`/`dinner`/`snack`/`pre_workout`/`post_workout`), `sort_order CHECK >= 0`.
22. `nutrition_food_items` — `user_id`, `meal_id`, `food_name TEXT NOT NULL`, `quantity NUMERIC(8,2) CHECK > 0`, `unit`, `calories NUMERIC(7,1) CHECK >= 0`, `protein_g NUMERIC(6,1) CHECK >= 0`, `carbs_g NUMERIC(6,1) CHECK >= 0`, `fat_g NUMERIC(6,1) CHECK >= 0`.

### F. AI Coach, Milestones & Notifications (`AUD-005`)
23. `ai_consents` — `user_id UUID UNIQUE NOT NULL` (`AUD-002`), `ai_chat_consent BOOLEAN DEFAULT false`, `allowed_data_scopes JSONB DEFAULT '[]'`, `photo_analysis_consent BOOLEAN DEFAULT false`, `consented_at`, `revoked_at`.
24. `ai_conversations` — `user_id`, `title`, `language` (`en`/`ar`), `created_at`, `updated_at`.
25. `ai_messages` — `user_id`, `conversation_id`, `role` (`user`/`assistant`), `content`, `context_summary JSONB`, `proposed_action_json JSONB`, `action_status` (`none`/`pending`/`approved`/`rejected`), `created_at`.
26. `milestones` — `user_id`, `milestone_key TEXT NOT NULL`, `achieved_at`, `metadata_json JSONB`, `UNIQUE (user_id, milestone_key)` (`AUD-001`).
27. `notification_preferences` *(split from `notifications` per `AUD-005`)* — `user_id UUID UNIQUE`, `workout_reminders`, `rest_timer_alerts`, `weight_reminders`, `measurement_reminders`, `weekly_reports`, `pr_alerts`, `milestone_alerts`, `reminder_time TIME`.
28. `notifications` — `user_id`, `type`, `title`, `body`, `is_read BOOLEAN DEFAULT false`, `delivered_via` (`in_app`/`browser`), `delivered_at`, `created_at`.

---

## 2. Row Level Security (RLS) & Cross-Tenant Anti-IDOR Rules (`AUD-001`)

1. **`profiles` Table RLS:** Explicitly uses **`auth.uid() = id`** (NOT `user_id`) for `SELECT`, `INSERT`, `UPDATE`, `DELETE`.
2. **All Root User-Owned Tables:** `USING (auth.uid() = user_id)` and `WITH CHECK (auth.uid() = user_id)`.
3. **All Child Tables (Parent-Row Ownership `WITH CHECK` Enforcement):**
   To prevent cross-tenant FK injection (IDOR), every child table's `INSERT` and `UPDATE` `WITH CHECK` policy verifies BOTH `auth.uid() = user_id` AND that the referenced parent row belongs to `auth.uid()`:
   - `split_versions`: `EXISTS (SELECT 1 FROM workout_splits s WHERE s.id = split_id AND s.user_id = auth.uid())`
   - `split_days`: `EXISTS (SELECT 1 FROM workout_splits s WHERE s.id = split_id AND s.user_id = auth.uid())`
   - `day_exercises`: verifies `split_days.user_id = auth.uid()` AND (if `custom_exercise_id IS NOT NULL`, verifies `custom_exercises.user_id = auth.uid()`)
   - `workout_sessions`: if `split_id IS NOT NULL`, verifies `workout_splits.user_id = auth.uid()`; if `split_day_id IS NOT NULL`, verifies `split_days.user_id = auth.uid()`
   - `workout_session_exercises`: verifies `workout_sessions.user_id = auth.uid()` AND (if `custom_exercise_id IS NOT NULL`, verifies `custom_exercises.user_id = auth.uid()`)
   - `exercise_sets`: verifies `workout_session_exercises.user_id = auth.uid()`
   - `nutrition_meals`: verifies `nutrition_logs.user_id = auth.uid()`
   - `nutrition_food_items`: verifies `nutrition_meals.user_id = auth.uid()`
   - `ai_messages`: verifies `ai_conversations.user_id = auth.uid()`
4. **System `exercises` Table:** `SELECT` allowed for `authenticated` role only; `INSERT`/`UPDATE`/`DELETE` denied to client roles.

---

## 3. Indexes (`AUD-001`)
Composite `(user_id, date/timestamp)` and FK indexes for fast user-scoped queries:
- `idx_workout_sessions_user_date ON workout_sessions (user_id, session_date DESC)`
- `idx_workout_sessions_user_status ON workout_sessions (user_id, status)`
- `idx_exercise_sets_session_ex ON exercise_sets (session_exercise_id, set_number)`
- `idx_body_weight_user_date ON body_weight_logs (user_id, logged_date DESC)`
- `idx_body_meas_user_date ON body_measurements (user_id, logged_date DESC)`
- `idx_progress_photos_user_date ON progress_photos (user_id, photo_date DESC)`
- `idx_nutrition_logs_user_date ON nutrition_logs (user_id, log_date DESC)`
- `idx_ai_messages_user_created ON ai_messages (user_id, created_at DESC)`
- `idx_notifications_user_created ON notifications (user_id, created_at DESC)`

---

## 4. Storage Policies (`AUD-002`)
- Buckets: `avatars` (`public = false`, `file_size_limit = 2097152`, `allowed_mime_types = ['image/jpeg','image/png','image/webp']`) and `progress-photos` (`public = false`, `file_size_limit = 10485760`, `allowed_mime_types = ['image/jpeg','image/png','image/webp']`).
- RLS on `storage.objects`:
  - `SELECT`/`INSERT`/`UPDATE`/`DELETE` require: `bucket_id IN ('avatars', 'progress-photos') AND (storage.foldername(name))[1] = auth.uid()::text`.
- Signed URL TTL: **120 seconds**.

---

## 5. Initial Template Provisioning RPC (`AUD-003`)
- Function: `public.provision_initial_duovolt_template()` — **`VOLATILE`**, **`SECURITY INVOKER`**.
- Idempotent via `(user_id, source_template_key = 'duovolt_initial_v1')` check; inserts independent user-owned `workout_splits`, `split_days` (Sunday D1–Saturday REST), and `day_exercises` (32 exercises, 70 sets) with zero invented reps/weights.
