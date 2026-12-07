# DUOVOLT — Beginner-Friendly Deployment Guide (Supabase + Gemini + GitHub Pages)

Follow these 4 clear steps in order. Never commit `.env` or secret API keys to GitHub.

---

## Step 1: Set Up Supabase Backend (Database, RLS & Storage)
1. Go to `https://supabase.com` and open your **duovolt** project.
2. In the left menu, open **SQL Editor** -> click **New query**.
3. Run the 3 SQL migration files **in exact order**:
   - First: paste and run `supabase/migrations/202612070001_initial_schema.sql`.
   - Second: paste and run `supabase/migrations/202612070002_rls_and_storage_policies.sql`.
   - Third: paste and run `supabase/migrations/202612070003_seed_exercises_and_template_rpc.sql`.
4. *(Optional Security Verification)* Paste and run `tests/rls_negative_verification.sql` in SQL Editor. You should see `NOTICE: ALL NEGATIVE RLS, ANTI-IDOR & TEMPLATE INDEPENDENCE CHECKS PASSED!` (it automatically rolls back all synthetic test data).
5. Go to **Project Settings -> API** and copy:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon public key** (`VITE_SUPABASE_ANON_KEY`)
   *(Never copy `service_role` into frontend code!)*

---

## Step 2: Deploy Edge Functions & Add Gemini API Key Secret
1. Get a Gemini API Key from Google AI Studio (`https://aistudio.google.com/apikey`).
2. Install Supabase CLI on your computer (`npm install -g supabase`) and log in (`supabase login`).
3. Link your project inside the `DUOVOLT/` folder:
   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   ```
4. Set the server-side Gemini secret (never stored in frontend):
   ```bash
   supabase secrets set GEMINI_API_KEY=your_real_gemini_api_key
   ```
5. Deploy both Edge Functions:
   ```bash
   supabase functions deploy ai-coach
   supabase functions deploy delete-account
   ```

---

## Step 3: Configure Supabase Auth Redirect URLs (GitHub Pages)
1. In Supabase Dashboard, go to **Authentication -> URL Configuration**.
2. Set **Site URL** to your GitHub Pages URL: `https://<your-github-username>.github.io/<repo-name>/`
3. Under **Redirect URLs**, add: `https://<your-github-username>.github.io/<repo-name>/**`

---

## Step 4: Push to GitHub & Enable GitHub Pages
1. Create a new repository on `https://github.com/new` (e.g., `duovolt`).
2. In your GitHub repo, go to **Settings -> Secrets and variables -> Actions -> Variables** tab and add two repository **Variables** (public client config):
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase anon public key
3. Go to **Settings -> Pages** -> under **Build and deployment -> Source**, select **GitHub Actions**.
4. Push the `DUOVOLT/` folder contents to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial DUOVOLT release"
   git branch -M main
   git remote add origin https://github.com/<your-username>/duovolt.git
   git push -u origin main
   ```
5. Open the **Actions** tab on GitHub:
   - **DUOVOLT CI** will automatically run `npm install`, `npx tsc --noEmit`, `npm run build`, and `npm test`.
   - **Deploy DUOVOLT to GitHub Pages** will build and publish your live site!
