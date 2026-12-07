# DUOVOLT — Security Audit Report

**Date:** 2026-12-07  
**Scope:** Frontend (`src/`), PostgreSQL Schema & RLS (`supabase/migrations/`), Private Storage, Edge Functions (`ai-coach`, `delete-account`), CSV/PDF Export, JSON Backup & Restore.

---

## 1. Security Controls Summary
| Domain | Control Implemented | Status |
|---|---|---|
| Secrets Isolation | Zero `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` references in `src/`. Gemini API key passed via `x-goog-api-key` header inside Edge Function only. | VERIFIED (Static) |
| Database Isolation (RLS) | `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` on all 28 tables. `profiles` enforces `auth.uid() = id`; all 10 child/relational tables enforce parent-row ownership in `WITH CHECK` to block cross-tenant FK injection (IDOR). | IMPLEMENTED (`NOT TESTED` on live DB yet) |
| Auth on GitHub Pages | PKCE flow (`flowType: 'pkce'`) prevents `#access_token` hash collisions with `HashRouter`; `PASSWORD_RECOVERY` routed cleanly to `#/auth/reset-password`. | IMPLEMENTED |
| Private Storage | `avatars` (2 MB) & `progress-photos` (10 MB) are `public = false`, enforce `image/jpeg`, `image/png`, `image/webp` allowlist (SVG blocked to prevent stored XSS), check `bucket_id` + `(storage.foldername(name))[1] = auth.uid()::text`, and use 120s short-lived signed URLs. | IMPLEMENTED |
| Account Deletion | `delete-account` Edge Function validates JWT + `confirm_deletion === true`, recursively purges nested Storage subfolders with `offset = 0` batching FIRST (aborting with HTTP 500 on failure), then deletes `auth.users` to cascade all 28 tables. | IMPLEMENTED |
| AI Coach Privacy | Requires explicit `ai_consents.ai_chat_consent === true`, uses caller JWT (`userClient`) so RLS enforces isolation, hard-excludes `progress_photos` & `avatars`, applies prompt-injection tag neutralization + `systemInstruction`, enforces 20/hr & 100/day rate limits + `maxOutputTokens: 1200`, and requires explicit user confirmation before any data change. | IMPLEMENTED |
| Export & Restore | CSV cells neutralize formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`, CWE-1236). PDF reports escape all HTML. JSON Restore caps payloads at 10 MB, overwrites all `user_id` values with `auth.uid()`, and topologically remaps all UUIDs. | IMPLEMENTED |
| Public Privacy | Neutral public theme names (`Telemetry`, `Atelier`, `Neutral`) — zero personal names exposed in UI dictionaries (`AUD-008`). | VERIFIED (Static) |

---

## 2. Independent Audit Findings Closure (`AUD-001` – `AUD-030`)
- `AUD-001`–`AUD-003`, `AUD-005`–`AUD-030`: **CLOSED** across Phases 0–9.
- `AUD-004` (CI Pipeline Green Run): `.github/workflows/ci.yml` is implemented; remains **OPEN** until executed on GitHub Actions upon repository push.
