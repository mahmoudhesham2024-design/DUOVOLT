# DUOVOLT — Quality Assurance & Test Report

**Date:** 2026-12-07  
**Reporting Policy:** Strict execution honesty — no test is marked `PASSED` unless actually executed.

---

## 1. Automated Test Suite Inventory (`tests/`)
| File | Coverage | Status |
|---|---|---|
| `tests/phase1.test.ts` | EN/AR i18n key parity, `AUD-008` zero personal-name leak, 3 theme definitions | `NOT TESTED` (requires `vitest` via `npm install`) |
| `tests/phase2.test.ts` | Image MIME allowlist, SVG blocking, 2MB/10MB size limits, 120s signed URL TTL | `NOT TESTED` (requires `vitest`) |
| `tests/phase3.test.ts` | Epley 1RM (1..15 reps, >15/37 -> null), volume math, skipped exercise exclusion, bilingual prev performance | `NOT TESTED` (requires `vitest`) |
| `tests/phase4.test.ts` | Progressive overload (`insufficient_data`, `increase_weight` compound/isolation, `review_technique`, `maintain`), volume aggregation, body weight trends | `NOT TESTED` (requires `vitest`) |
| `tests/phase5.test.ts` | Mifflin-St Jeor BMR/TDEE (`male`/`female`/`unspecified`), cutting BMR safety floor, macro bounds, daily sums | `NOT TESTED` (requires `vitest`) |
| `tests/phase6.test.ts` | AI scope sanitization (strips `progress_photos`/`avatars`), prompt length cap, XML prompt-injection neutralization, rate limit constants | `NOT TESTED` (requires `vitest`) |
| `tests/phase7.test.ts` | Rest-aware streaks, attendance %, personal milestones, cautious recovery indicators | `NOT TESTED` (requires `vitest`) |
| `tests/phase8.test.ts` | CSV formula-injection neutralization, UTF-8 BOM, 10MB backup cap, schema validation, `auth.uid()` overwrite, topological UUID remapping | `NOT TESTED` (requires `vitest`) |
| `tests/rls_negative_verification.sql` | Two-user RLS read isolation, cross-tenant FK injection (IDOR) rejection, 32-exercise/70-set template idempotency & split independence | `BLOCKED` (awaiting live Supabase SQL Editor execution) |

---

## 2. Executed Sandbox Static Verification (`PASSED`)
Executed directly via Node.js inside the sandbox workspace:
- **JSON Syntax Validation:** `PASSED` (`package.json`, `tsconfig.json`, `src/locales/en.json`, `src/locales/ar.json`).
- **i18n Key Parity (`en.json` vs `ar.json`):** `PASSED` (100% parity across all keys).
- **Privacy Check (`AUD-008`):** `PASSED` (0 personal names in locale files).
- **Frontend Secret Scan:** `PASSED` (0 references to `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in `src/`).
- **SQL Migration Structural Check:** `PASSED` (28 `CREATE TABLE` definitions, `profiles` RLS `auth.uid() = id`, SVG excluded, exact 32 exercises / 70 sets in `provision_initial_duovolt_template()`).
- **Route Completeness Check:** `PASSED` (0 placeholder routes; `ModulePlaceholderPage.tsx` removed).

---

## 3. How to Execute Full CI Verification (`AUD-004`)
Run locally or push to GitHub (triggers `.github/workflows/ci.yml` automatically):
```bash
npm install
npx tsc --noEmit
npm run build
npm test
```
