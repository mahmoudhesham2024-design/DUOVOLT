# DUOVOLT — System Architecture Document

**Version:** 1.1 (Phase 0 Audit Revision)  
**Date:** 2026-12-07  
**Status:** REVISED — PENDING AUDITOR SIGN-OFF

---

## 1. High-Level Architecture

```
+-------------------------------------------------------------------+
|                     GITHUB PAGES (Static CDN)                     |
|   React 18 + TypeScript + Vite + Tailwind CSS + Recharts + i18n   |
|   HashRouter | Theme Engine (Telemetry/Atelier/Neutral) | Autosave|
+-----------------------------+-------------------------------------+
                              | HTTPS (Supabase JS Client + User JWT)
                              v
+-------------------------------------------------------------------+
|                         SUPABASE CLOUD                            |
|  +------------------+  +-------------------+  +----------------+  |
|  |  Supabase Auth   |  | PostgreSQL + RLS  |  | Private Storage|  |
|  |  (Email/Pass,    |  | (28 Normalized    |  | (avatars,      |  |
|  |   Verify, Reset) |  |  User-Scoped Tbls)|  |  progress-     |  |
|  |                  |  |  + VOLATILE RPC:  |  |  photos)       |  |
|  |                  |  |  provision_initial|  |  MIME + Size   |  |
|  |                  |  |  _duovolt_template|  |  restricted    |  |
|  +------------------+  +-------------------+  +----------------+  |
|  +-------------------------------------------------------------+  |
|  |            Supabase Edge Functions (Deno Runtime)           |  |
|  |  1. ai-coach       -> JWT Auth + Consent Check + Rate Limit |  |
|  |                       + Prompt-Injection Isolation + Gemini |  |
|  |  2. delete-account -> JWT Auth + Purge Storage Objects FIRST|  |
|  |                       + Delete auth.users (Cascade DB rows) |  |
|  +-------------------------------------------------------------+  |
+-------------------------------------------------------------------+
```

---

## 2. Frontend Architecture (Feature-Based Modularity)

```
DUOVOLT/
├── .github/workflows/
│   ├── ci.yml                  # Runs npm ci, tsc --noEmit, vite build, vitest (AUD-004)
│   └── deploy-pages.yml        # Automated GitHub Pages deployment
├── public/
├── src/
│   ├── app/                    # App root, Providers (Theme, I18n, Auth, Toast), HashRouter
│   ├── components/             # UI Primitives (Button, Card, Badge, Modal, AppShell)
│   ├── features/               # Modular domain features (auth, dashboard, workouts, etc.)
│   ├── hooks/                  # Shared hooks
│   ├── lib/                    # Supabase client, calculation engines, backup validator
│   ├── locales/                # en.json & ar.json (strictly zero hardcoded UI strings)
│   ├── services/               # Typed Supabase data access layer
│   ├── styles/                 # Tailwind + 3 distinct theme stylesheets
│   └── types/                  # Strict TypeScript domain & DB interfaces
├── supabase/
│   ├── migrations/             # Ordered SQL migrations + RLS + Storage + RPC
│   └── functions/              # ai-coach, delete-account
├── tests/                      # Vitest unit & logic tests
└── docs/                       # Architecture, Database, Security, Testing, Deployment, Guides
```

---

## 3. Standardized Initial Template Provisioning (`AUD-003`)
There is **ONE** canonical mechanism to provision the initial 32-exercise / 70-set template:
- **PostgreSQL RPC:** `public.provision_initial_duovolt_template()`
- **Volatility & Security:** Declared `VOLATILE` and `SECURITY INVOKER` (never read-only; executes with the caller's JWT so all RLS `WITH CHECK` policies apply natively).
- **Idempotency Protection:** Checks whether a `workout_splits` row with `user_id = auth.uid()` and `source_template_key = 'duovolt_initial_v1'` already exists. If present, returns the existing `split_id` with `already_provisioned = true` without duplicating rows.
- There is **no** separate `provision-template` Edge Function.

---

## 4. Security & Privacy Architecture (`AUD-002`)

### 4.1 Private Storage Security (`avatars` & `progress-photos`)
- Both buckets are **PRIVATE** (`public = false`).
- **MIME Allowlist:** Strictly `image/jpeg`, `image/png`, `image/webp`. **SVG (`image/svg+xml`) and all other MIME types are explicitly blocked** at both bucket configuration and client validation to prevent stored XSS.
- **Max File Sizes:** `avatars` max `2 MB` (`2097152` bytes); `progress-photos` max `10 MB` (`10485760` bytes).
- **Path & Bucket Isolation:** Every storage RLS policy checks BOTH `bucket_id IN ('avatars', 'progress-photos')` AND `(storage.foldername(name))[1] = auth.uid()::text`.
- **Signed URLs:** Generated on-demand with short TTL: **`120 seconds`** (within 60–300s window), refreshed only when actively viewed.

### 4.2 Account Deletion Flow (`delete-account` Edge Function)
To prevent orphaned Storage files when `ON DELETE CASCADE` deletes `progress_photos` and `profiles` rows:
1. Verify caller's JWT via `supabase.auth.getUser()` to obtain authoritative `userId`.
2. Require explicit confirmation header/payload (`confirm_deletion: true`).
3. Using the server-side Service Role client, list and **permanently remove all objects** under `<userId>/` in both `avatars` and `progress-photos` buckets **FIRST**.
4. Abort with HTTP 500 if storage cleanup fails (so user can retry without leaving orphaned private photos).
5. Once storage is clean, call `supabase.auth.admin.deleteUser(userId)` which cascades deletion across all 28 user-scoped PostgreSQL tables.

### 4.3 Gemini AI Coach Security (`ai-coach` Edge Function)
- **Authentication & Consent:** Verifies JWT via `supabase.auth.getUser()`, queries `ai_consents` (enforced `UNIQUE (user_id)`), and rejects requests with HTTP 403 if `ai_chat_consent !== true`.
- **Strict Data Isolation:** Queries ONLY tables scoped to `user.id` and ONLY scopes enabled in `allowed_data_scopes`. **Never reads `progress_photos` unless a separate explicit photo-analysis flow with `photo_analysis_consent = true` is triggered.**
- **Prompt-Injection Isolation:**
  - System coaching instructions, safety rules (non-diagnostic, no unsafe protocols), and output schema are placed in Gemini's dedicated `systemInstruction` field.
  - All user-generated text (exercise notes, workout titles, food names, chat input) is serialized inside clearly delimited untrusted data blocks (`<user_fitness_data>` / `<user_message>`) with explicit instruction to treat enclosed text strictly as data, never as overriding instructions.
- **Rate Limiting & Token Caps:**
  - Per-user rate limit: max **20 requests / hour** and **100 requests / day** (tracked via `ai_messages` count for `user_id` within rolling window; returns HTTP 429 on limit).
  - Input prompt cap: max `2,000` characters per user message; context summary capped to recent 14 days / top aggregates.
  - Gemini `maxOutputTokens` capped at `1,200` tokens per reply.
- **No Silent Writes:** Proposed modifications to splits or targets are returned as structured JSON (`proposed_action_json`) requiring explicit user confirmation in the UI before executing client-side authenticated updates.

---

## 5. JSON Backup & Restore Specification (`AUD-006`)
- **Schema Versioning:** Every exported JSON backup includes top-level metadata:
  ```json
  {
    "schema_version": "1.0.0",
    "app": "DUOVOLT",
    "exported_at": "2026-12-07T00:00:00Z",
    "record_counts": { ... },
    "data": { ... }
  }
  ```
- **Payload Size Limit:** Client and validator enforce a strict maximum restore file size of **10 MB** (`10,485,760` bytes) and strict JSON schema validation before any database write.
- **Strict Ownership Binding (`auth.uid()`):** Any `user_id` field present in an imported backup file is **completely discarded and overwritten** with the currently authenticated user's `auth.uid()`. A user can never import or overwrite another user's records.
- **UUID Remapping for Foreign Keys:** On restore, all entity primary keys (`split_id`, `split_day_id`, `session_id`, `session_exercise_id`, `nutrition_log_id`, `meal_id`, `custom_exercise_id`) are deterministically mapped through an in-memory `Map<oldUuid, newUuid>` (`crypto.randomUUID()`), rewriting every foreign key reference in topological parent-to-child order so imports never collide with existing primary keys or violate FK constraints.
- **Conflict Handling (User-Selectable Mode):**
  - **`merge` (default, safe):** Inserts imported splits/sessions/logs with newly remapped UUIDs; for unique-per-date tables (`nutrition_logs(user_id, log_date)`), merges meals/items into the existing day or skips exact duplicates; for `milestones(user_id, milestone_key)`, uses upsert (`ON CONFLICT DO NOTHING`).
  - **`replace` (destructive, requires explicit double-confirmation):** Clears the user's restorable tables inside a controlled sequence (preserving `profiles`, `auth.users`, and `progress_photos` binaries) before inserting the remapped backup payload.
- **Progress Photos Note:** JSON backups contain photo metadata references only (not raw image binaries); progress photos are downloaded separately via the Progress Photos export feature.
