# DUOVOLT — Product & Technical Requirements Specification

**Product Name:** DUOVOLT  
**Tagline:** TWO MINDS. ONE DRIVE. INFINITE PROGRESS.  
**Version:** 1.1 (Phase 0 Audit Revision)  
**Date:** 2026-12-07  
**Status:** REVISED — PENDING AUDITOR SIGN-OFF

---

## 1. Product Vision & Privacy Model
DUOVOLT is a private, multi-user personal fitness management platform built for strength training, body composition tracking, nutrition logging, progress analytics, and AI-assisted coaching.

- **Initial Users:** Project Owner and Saeed (each with an independent account and optional explicit provisioning of the shared initial workout template).
- **Future Users:** Open public email/password registration. New registrants start with an empty dashboard and a clear invitation to create their first workout split.
- **Strict Privacy Model:** Every account is 100% isolated. No public sharing of workout data, no leaderboards, no cross-user comparisons, and **zero exposure of initial users' names, identities, or personal data** anywhere in the UI, code, or database to other registrants.

---

## 2. Technology Stack
| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 18, TypeScript 5, Vite 5 | Feature-based modular architecture |
| Styling | Tailwind CSS 3 + CSS Custom Properties | Distinct visual tokens per theme + Light/Dark modes |
| Routing | React Router v6 (`HashRouter`) | GitHub Pages-compatible without server rewrites |
| Charts & Icons | Recharts, Lucide React | Responsive analytical visualizations |
| Backend | Supabase (Auth, PostgreSQL, Storage, Edge Functions) | Strict Row Level Security (RLS) on all tables & buckets |
| AI Engine | Google Gemini API (via Supabase Edge Functions) | Server-side secret only; never exposed to client |
| Hosting & CI | GitHub Pages + GitHub Actions CI + Supabase Cloud | Automated `tsc`, `vite build`, `vitest`, and deployment |

---

## 3. Branding & Three Distinct Theme Profiles
Themes differ in **layout character, typography, surface texture, border geometry, and visual language**—not merely accent colors—while keeping 100% identical functionality.

To protect user privacy (`AUD-008`), **neutral public-facing theme display names** are used in all UI dictionaries so personal names ("Owner", "Saeed") are never exposed to public registrants:

1. **`telemetry` — Public Name: "Telemetry" / "تليمتري"** *(Project Owner visual identity)*:
   - Dark futuristic interface, black & graphite surfaces, technical dot-grid texture, crisp 1px telemetry borders, electric blue (`#2563EB` / `#38BDF8`) accents, geometric sans (`Space Grotesk`) + tabular monospace (`JetBrains Mono`) metrics, BI-dashboard-inspired KPI cards.
2. **`atelier` — Public Name: "Atelier" / "أتيليه"** *(Saeed visual identity)*:
   - Creative editorial interface inspired by Applied Arts & textiles, warm linen/cream and deep burgundy (`#7C1D36`) with muted sage/terracotta complementary tones, subtle woven paper texture, editorial serif headings (`Playfair Display` / `Amiri`), refined body typography, and generous gallery framing.
3. **`neutral` — Public Name: "Neutral" / "متوازن"** *(Default for new registrations)*:
   - Balanced neutral slate/stone surfaces, accessible WCAG AA contrast, clean modern sans typography (`Inter` / `IBM Plex Sans Arabic`).

All three themes support **Light Mode** and **Dark Mode**, persistent per user, responsive layout, and proper Arabic typography.

---

## 4. Internationalization (i18n)
- **Languages:** Arabic (`ar`, true RTL `dir="rtl"`) and English (`en`, true LTR `dir="ltr"`).
- **Coverage:** 100% of UI text, navigation, forms, validation messages, modals, notifications, reports, and AI responses.
- **Rules:** Zero hardcoded user-facing strings in components; persisted preference; localized dates/numbers via `Intl`; CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`).

---

## 5. Initial Shared Workout Template (Explicit Provisioning)
Shared **template structure only** (zero invented reps, weights, or historical performance). Provisioned via an explicit user-triggered PostgreSQL RPC so every user receives an independent, private copy.

- **Total:** 32 exercises | 70 prescribed sets | 5 training days | 2 rest days.
- **Sunday — D1 (7 exercises, 15 sets):**
  1. Machine Incline Press — 3 sets
  2. Cable Y-Raises — 2 sets
  3. W.Grip Lat Pulldown — 3 sets
  4. Kelso-Shrugs — 2 sets
  5. Chest Fly — 2 sets
  6. SA.Lat Pullover — 2 sets
  7. Reverse Curl — 1 set
- **Monday — D2 (6 exercises, 12 sets):**
  1. Leg Press — 2 sets
  2. DB RDLs — 2 sets
  3. Leg Extension — 2 sets
  4. Leg Adduction — 2 sets
  5. Lying Leg Curl — 2 sets
  6. Smith Calf-Raises — 2 sets
- **Tuesday — D3 (7 exercises, 15 sets):**
  1. Shoulder Press — 1 set
  2. DB Lateral Raises — 3 sets
  3. SA.Reverse Fly — 2 sets
  4. Triceps Pushdown — 3 sets
  5. Preacher Curl — 3 sets
  6. SA.Triceps Overhead — 2 sets
  7. Reverse Curl — 1 set
- **Wednesday — REST**
- **Thursday — D4 (6 exercises, 14 sets):**
  1. DB Flat Press — 2 sets
  2. W.Grip Seated-Row — 3 sets
  3. Cable Incline Fly — 3 sets
  4. Iliac Cable Row — 2 sets
  5. Leg Adduction — 2 sets
  6. Leg Extension — 2 sets
- **Friday — D5 (6 exercises, 14 sets):**
  1. Shoulder Press — 1 set
  2. Cable Lateral Raises — 3 sets
  3. DB Seated Curl — 3 sets
  4. SA.Triceps Pushdown — 3 sets
  5. DB Hummer Curl — 2 sets
  6. Lying Leg Curl — 2 sets
- **Saturday — REST**

---

## 6. Exact Calculation Specifications (`AUD-007`)

### 6.1 Strength Analytics & Estimated 1RM
- **Formula:** Standardized exclusively on the **Epley Formula** (avoids Brzycki's division-by-zero singularity at 37 reps):
  $$\text{Estimated 1RM} = \begin{cases} w & \text{if } r = 1 \\ w \times \left(1 + \frac{r}{30}\right) & \text{if } 2 \le r \le 15 \\ \text{null (unreliable above 15 reps)} & \text{if } r > 15 \end{cases}$$
- **Edge Cases:**
  - If `weight_kg <= 0` or `reps <= 0` or `is_completed = false`: excluded from 1RM calculation (returns `null`).
  - If `reps > 15`: UI displays *"1RM estimate unavailable for sets > 15 reps"* rather than producing an inflated number.
  - Rounded to 1 decimal place (`Math.round(val * 10) / 10`).
  - Always labeled explicitly as **Estimated 1RM** (`1RM تقديري`) in UI and reports.
- **Training Volume:**
  - Set volume = `weight_kg * reps` (only for completed sets with `weight_kg > 0` and `reps > 0`).
  - Session volume = sum of completed set volumes.

### 6.2 Progressive Overload Suggestions (Transparent & Editable)
Evaluated strictly against the user's **last 2 completed sessions** for the same exercise (requires $\ge 2$ sessions; otherwise displays *"Log more sessions for suggestions"*):
- **Increase Weight (`+2.5 kg` for compound / `+1.25 kg` for isolation):** All prescribed sets in the last 2 consecutive sessions met or exceeded the upper target rep range (or $\ge 10$ reps if no target range is set) at the same weight.
- **Increase Reps (`+1 to +2 reps`):** Weight was increased in the most recent session OR reps are within the target range but below the upper bound across sets.
- **Maintain Load:** Performance was stable within 10% of previous volume with incomplete target reps.
- **Review Technique / Recovery Check:** Volume dropped by $> 15\%$ across 2 consecutive sessions at the same or lower load.
- Every suggestion displays the exact rule triggered and can be edited or dismissed by the user.

### 6.3 Nutrition: Mifflin-St Jeor BMR, TDEE & Macro Splits
All nutrition outputs are labeled explicitly as **estimates, not medical prescriptions**, and all targets are manually editable.
- **BMR (Mifflin-St Jeor):**
  - Male: $\text{BMR} = 10 \times \text{weight\_kg} + 6.25 \times \text{height\_cm} - 5 \times \text{age} + 5$
  - Female: $\text{BMR} = 10 \times \text{weight\_kg} + 6.25 \times \text{height\_cm} - 5 \times \text{age} - 161$
  - Unspecified / Prefer not to say: midpoint average $\text{BMR} = 10 \times \text{weight\_kg} + 6.25 \times \text{height\_cm} - 5 \times \text{age} - 78$ (labeled as neutral midpoint estimate).
- **Activity Multipliers (TDEE = BMR × Multiplier):**
  - `sedentary`: `1.2`
  - `lightly_active` (1–3 days/wk): `1.375`
  - `moderately_active` (3–5 days/wk): `1.55`
  - `very_active` (6–7 days/wk): `1.725`
  - `extra_active` (physical job / 2x daily): `1.9`
- **Calorie Goal Adjustments:**
  - `cut`: $\max(\text{BMR} \times 1.0, \text{TDEE} - 450)$ (safety floor prevents extreme deficit recommendations)
  - `maintain`: $\text{TDEE}$
  - `bulk`: $\text{TDEE} + 300$
- **Default Macro Splits (Editable):**
  - Protein: `2.0 g / kg` body weight (`4 kcal/g`), capped at 40% of total calories.
  - Fat: `25%` of total calories (`9 kcal/g`), with a minimum floor of `0.6 g / kg`.
  - Carbohydrates: Remaining calories divided by `4 kcal/g` (floored at `0 g`).

### 6.4 Rest-Aware Training Streak Rules
Calculated using the user's **local calendar date** (`session_date DATE` in `YYYY-MM-DD`, never UTC timestamps):
- A **scheduled training day** with $\ge 1$ `completed` workout session increments the active streak by `+1`.
- A **scheduled rest day** preserves the current streak without breaking it (does not increment if no workout was done; increments by `+1` if user voluntarily completed a session on a rest day).
- **Today (incomplete day):** If today is a scheduled training day and hasn't ended yet, it does not break the streak from yesterday.
- **Missed scheduled training day (in the past):** Resets the active streak to `0`.
- **No active split configured:** Streak counts consecutive calendar days with completed sessions (gap $> 1$ day resets to `0`).

---

## 7. Core Functional Modules Summary
- **Auth & Profile:** Email/password register, login, logout, verify, password recovery/reset, avatar, settings, full account deletion.
- **Workout Splits & Library:** Multi-split CRUD, versioning/snapshots, categorized library + custom exercises.
- **Live Workout & Rest Timer:** Dual autosave (`localStorage` + Supabase), refresh recovery, previous performance display, circular countdown timer with audio/browser alerts.
- **Body Progress & Photos:** Dated weight/measurements (never overwritten), private Storage progress photos with signed URLs, timeline & before/after slider, **never auto-sent to Gemini**.
- **Gemini AI Coach:** Secure Edge Function, explicit consent, data transparency, bilingual chat, proposal preview before any data modification.
- **Calendar, Achievements, Notifications & Recovery:** Local-date calendar, rest-aware streaks, personal-only milestones, honest permission handling, cautious workload indicators.
- **Data Management:** CSV exports, PDF reports, versioned JSON Backup & Restore, account deletion.
