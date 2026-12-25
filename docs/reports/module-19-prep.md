# Module 19 Preparation Report — Part A Fixes (`A1–A14`) & Production Readiness (`B1–B10`)

> **Preparation only.** No account or project was created or upgraded, nothing was deployed, nothing was purchased, repository visibility was not changed, and no migration was applied to the cloud dev project `qefnicuuhtnakbuiujuq`.

## 1. Commits Pushed on `master`
- **`593d016`** — `fix: voice safety, university draft checks, translation guard, IBAN redaction and visa form UX` (Part A: `A1–A14`)
- **`3e93e15`** — `chore: B1 config seed migration, B3 output tracing includes, B5 Zod env validation`
- **`d99ae22`** — `feat: B2 signed upload URL for PDF templates and binary fill stream`
- **`ab6103f`** — `feat: B4 Vercel Schedules, retention dry-run job, maxDuration and job concurrency lock`
- **`f48aae7`** — `perf: B6 replace select('*') with explicit needed columns`
- **`852b4de`** — `feat: B7 admin system health page (/config/health)`
- **`e58aa49`** — `docs: B8 restore procedure with Storage backup options and B10 French go-live checklist`
- **`37c03d0`** — `chore: B9 revoke PUBLIC/anon execute on internal helper functions (migration)`
- Final fix commit follows for duplicate `<ConfigSectionNav />` on `/config/health`, unused `StudentRow` import, `module-16-notes-and-templates.spec.ts` `listitem` selector, `docs/SPEC.md`, `docs/reports/module-18.md`, and this report.

## 2. Verification Commands Run (Real Results)
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
- `npm run test` (`vitest run`): **passed — 86/86 files, 249/249 tests** (includes `sql-audit-regression.test.ts` and all live RLS tests)
- `npm run build` (`next build`): **passed** (111/111 routes including `/config/health`, `/api/jobs/retention`, `/api/pdf-forms/upload-url`)
- `A10` real-catalog self-check against live `universities` table: **`578 rows checked, 0 refused`**
- `A12` repeat check: `tests/e2e/module-16-notes-and-templates.spec.ts --repeat-each=10 --workers=1` → **`10/10 passed` (3.0m)**
- Full sequential Playwright run (`npx playwright test --workers=1`, with fake `GROQ_API_KEY`, `GROQ_STT_MODEL=whisper-large-v3-turbo`, fake `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL=http://127.0.0.1:4199`):
  - Initial pass: **32/33 passed (15.7m)**; single failure was `module-16-notes-and-templates.spec.ts` line 99 (row locator used `div` instead of `listitem`).
  - Re-run after tightening locator to `panel.getByRole("listitem")`: **`module-16-notes-and-templates.spec.ts` passed (18.6s)**.
  - Re-run of `module-19-health.spec.ts` after removing duplicate `<ConfigSectionNav />` and scoping assertions to `#main-content`: **`passed` (18.7s)**.
- `npx tsx scripts/cleanup-test-accounts.ts`: **passed** (only the 5 permanent demo employees remain, zero stray test accounts).

## 3. Item-by-Item Status (`A1–A14`, `B1–B10`)

### Part A — Fixes (`593d016`)
- [x] **A1** (panel close during recording): `bag.cancelled = true` and `bag.unmounted = true` set BEFORE stopping tracks/recorder; in-flight `/api/transcribe` aborted via `AbortController`. Proven by `tests/e2e/module-19-part-a-voice.spec.ts` (0 uploads after closing drawer while recording).
- [x] **A2** (panel close while permission asked + Escape): post-`getUserMedia` check stops all tracks immediately if unmounted/cancelled; `Escape` cancels during both `asking_permission` and `recording` without closing the drawer. Proven by `tests/e2e/module-19-part-a-voice.spec.ts` (0 live tracks, 0 uploads, drawer stays open).
- [x] **A3** (text typed during recording kept at cursor): `ChatComposerBar` reads live `inputRef.current` inside `handleTranscript`. Proven by `tests/e2e/module-19-part-a-voice.spec.ts` (cursor insertion `"AAA bonjour Nour BBB"` and typing during recording `"AAA typed during recording bonjour Nour"`).
- [x] **A4** (language shown matches `localStorage`): `useSyncExternalStore` with `"auto"` server snapshot. Proven by `tests/e2e/module-19-part-a-voice.spec.ts` (`ar` survives reload).
- [x] **A5** (same-origin check): `src/app/api/transcribe/route.ts` compares `Origin` host against `x-forwarded-host` (first entry) or `Host`. Proven by `tests/unit/module19-part-a.test.ts` (`127.0.0.1:4100` → 200, forwarded host → 200, foreign origin → 403).
- [x] **A6** (missing/invalid `durationSeconds`): returns HTTP `400` for missing, empty, non-numeric, negative, or `> 60`. Proven by `tests/unit/module19-part-a.test.ts`.
- [x] **A7** (extracted programs & documents): checkboxes on every program and document; unverified programs (`quoteVerified === false`) start unticked with amber warning; `level_id` matched from managed levels; docs saved under ticked/found levels (never hardcoded to `master`, warns if no level selected); programs deduplicated by normalized name + `level_id`; write errors surfaced as warnings. Proven by `tests/unit/module19-part-a.test.ts` and `tests/e2e/module-19-part-a-draft.spec.ts`.
- [x] **A8** (fees): `src/features/universities/fee-currency.ts` converts common words/symbols (`€`/`euros`/`يورو`, `$`/`dollars`/`دولار`, `£`, `CHF`, `TND`/`DT`, `RON`) to ISO codes; unknown currency stays `null` (never guesses `EUR`); fee shown in `Fiche établissement` (`Gratuit` when 0, hidden when unknown) and editable in `university-fee-fields.tsx`. Proven by `tests/unit/module19-part-a.test.ts` and `tests/e2e/module-19-part-a-draft.spec.ts`.
- [x] **A9** (country missing from list): shows `"Pays absent de la liste, demandez à l’administrateur de l’ajouter."` in draft review AND explains beside the disabled Save button what is missing (`name`, `country`, `currency`, `level for docs`). Proven in `fill-from-text-panel.tsx` and `university-fee-fields.tsx`.
- [x] **A10** (strict translation guard): compares currency per amount, standalone months (English `"may"` counted as month only when capitalized or beside day/year), decimal equivalence (`1,500.50` === `1500.5`). Proven by `tests/unit/module19-part-a.test.ts` AND live catalog self-check (`578 rows checked, 0 refused`).
- [x] **A11** (chat memory redaction): fixed `m[1].slice(0, 2).toUpperCase()` in `redact-sensitive.ts` so valid IBANs in lowercase or followed by a bank name (`TN59 ... 8831 BIAT`, `FR14 ... 606 BANQUE BNP`) are redacted; added `c['’]est` password copula; Campus France strings preserved. Proven by `tests/unit/module19-part-a.test.ts`, `tests/unit/module17-chat-behavior.test.ts`, and `tests/unit/module17-part-a-fixes.test.ts`.
- [x] **A12** (unstable note test): scoped assertions to `panel = page.getByRole("tabpanel")` and row locator to `panel.getByRole("listitem")`. Ran `--repeat-each=10 --workers=1` → **10/10 passed**.
- [x] **A13** (visa form details): `"Réponses données"` keeps temporarily empty rows open until Remove or re-preview (pruned before fill), hides old preview when application changes, and sorts answers in paper form order (`page`, `questionNumber`).
- [x] **A14** (browser tests): `tests/e2e/module-19-part-a-voice.spec.ts` (fake mic + mocked `/api/transcribe` + fake `GROQ_API_KEY`) and `tests/e2e/module-19-part-a-draft.spec.ts` (`"Extraire un brouillon"` via fake local Anthropic HTTP server on `127.0.0.1:4199`, verifying saved DB rows) both passed.

### Part B — Module 19 Preparation
- [x] **B1** (fresh DB from migrations alone): added `supabase/migrations/20261218010050_seed_agency_config_data.sql` (`on conflict do nothing`, zero fake data) right before `20261218010100`. **Proven** on an isolated empty local Supabase Postgres 17.12 Docker container (`public.ecr.aws/supabase/postgres:17.12.0.000` with `auth`/`storage` stubs, ZERO `seed.sql`): **54/54 migrations applied cleanly** (`countries=7, levels=4, document_types=33, requirements=35, app_settings=10, study_fields=37, universities=3`). **NOT TESTED**: full `supabase db reset` via Supabase CLI stack + re-running both TS import scripts against local Storage/Auth containers (since `supabase/config.toml` is not initialized in the repo). **Not applied** to dev cloud DB `qefnicuuhtnakbuiujuq`.
- [x] **B2** (Vercel 4.5 MB file size limit):
  - Blank PDF templates now upload directly from browser to private `pdf-templates` bucket via `POST /api/pdf-forms/upload-url` (`createSignedUploadUrl`), then `POST /api/pdf-forms/upload` confirms by JSON `{ storagePath, name, countryId }`, inspects on server, and removes invalid/duplicate objects.
  - `POST /api/pdf-forms/fill` now returns raw binary `application/pdf` (no `+33%` base64 JSON bloat) with summary metadata in base64url header `X-Pdf-Fill-Summary`.
  - **Audit of other file routes**:
    - `/api/emails/[id]/attachments/[part]`: streams directly from IMAP with allowlist (`application/pdf`, `image/png`, `image/jpeg`, `image/gif`, `image/webp`), `nosniff`, `CSP: sandbox; default-src 'none'`. Note: single attachments > 4.5 MB would hit Vercel's response limit (future: stream via short-lived Storage signed URL if needed).
    - `/api/exports/{students,activity,statistics}`: CSV streams, typically < 1 MB.
    - `/api/pdf-forms/saved/[id]` & `/api/pdf-forms/templates/[id]`: return raw binary PDF streams (no base64). Note: templates or saved forms > 4.5 MB would need a signed Storage redirect instead of proxying through Next.
    - `/api/transcribe`: capped at **3 MB** (`MAX_VOICE_BYTES`) — safely below 4.5 MB.
- [x] **B3** (`outputFileTracingIncludes`): added `src/styles/tokens.css` and `src/assets/fonts/*.ttf` in `next.config.ts`. Verified inside `.next/server/app/**/.nft.json`: `NotoSans-Regular.ttf` / `Cairo-Regular.ttf` listed in **5/5** `pdf-forms` route manifests (including `api/pdf-forms/fill/route.js.nft.json`) and **63** manifests total; `tokens.css` listed in **63** manifests.
- [x] **B4** (Vercel Schedules + retention + concurrency lock):
  - Created `vercel.json` using modern **`schedules`** (NOT legacy `crons`), `regions: ["dub1"]` (next to Supabase `eu-west-1`), `timezone: "Africa/Tunis"`, `requestMethod: "GET"`:
    - `email-sync`: `*/15 7-19 * * *` → `/api/jobs/sync`
    - `email-sync-20h`: `0 20 * * *` → `/api/jobs/sync`
    - `reminders-and-digest`: `50 7 * * *` → `/api/jobs/reminders` (digest window opened at `07:45` Tunis so ready before 08:00)
    - `email-retention-dry-run`: `0 2 * * *` → `/api/jobs/retention?dryRun=1`
  - Built `src/features/emails/retention.ts` & `src/app/api/jobs/retention/route.ts` (dry-run default, skips emails linked to `email_ai_changes`, `student_tasks.source_email_id`, `review_status = 'confirmed'`, or decision categories). **Correction (Module 19 fixes)**: at the time of `ab6103f`, `runEmailSync` still called `pruneExpiredEmailBodies` directly (so sync pruned for real instead of leaving retention solely to `/api/jobs/retention?dryRun=1`). This was fixed in Module 19 fixes by removing the call from `runEmailSync`.
  - Added `maxDuration = 60` on all 3 job routes and Postgres lock migration `20261225030000_module19_job_locks.sql` (not pushed to dev DB) + `src/lib/cron/job-lock.ts`.
  - Proven by `tests/unit/module19-b4-schedules-lock.test.ts` (2 concurrent calls process once; dry-run skips decision-linked emails; `vercel.json` validated).
- [x] **B5** (env validation at startup): created `src/lib/env.ts` (Zod schema for all env vars; in production refuses non-Anthropic `ANTHROPIC_BASE_URL`, missing/short `< 32` `CRON_SECRET`, missing/invalid `CREDENTIALS_ENCRYPTION_KEY`, and dev project ref `qefnicuuhtnakbuiujuq`), wired via `src/instrumentation.ts` (skipped during `next build`), updated `.env.example` (names only). Proven by `tests/unit/module19-env.test.ts` (6/6 passed).
- [x] **B6** (light database): replaced **22/26** `select("*")` calls across `applications`, `emails`, `pdf-forms`, `students`, `universities`, and `visa-scholarships` with explicit columns (the **4 remaining** are inside import scripts `src/features/visa-scholarships/importer*.ts`, kept intentionally for full upsert diffing). `student_identity` selects explicit `STUDENT_IDENTITY_COLUMNS` (no `created_at`/`updated_at`).
  - **200-student local `EXPLAIN (ANALYZE, BUFFERS)` table** (isolated Postgres 17.12 container, 200 students / 120 applications / 100 emails):

| Query | Time (ms) | Plan / Index Used | Rows Read |
| --- | ---: | --- | ---: |
| Q1 Students list (newest 25) | 0.251 | `Index Scan using idx_students_registered_on` | 26 |
| Q2 Students filter country + status | 0.129 | `Index Scan using idx_students_registered_on` | 25 |
| Q3 Students assigned to employee | 0.110 | `Seq Scan on students` (5 pages at 200 rows) | 25 |
| Q4 Fuzzy name search (`pg_trgm`) | 3.617 | `Seq Scan on students` (10 pages at 200 rows) | 0 |
| Q5 Student detail by PK | 0.068 | `Index Scan using students_pkey` | 1 |
| Q6 Student applications by `student_id` | 0.067 | `Seq Scan on applications` (2 pages / 120 rows) | 1 |
| Q7 Student emails newest 20 | 0.078 | `Seq Scan on emails` (2 pages / 100 rows) | 1 |
| Q8 Emails to check queue | 0.094 | `Seq Scan on emails` (3 pages / 100 rows) | 20 |
| Q9 Universities active by country | 0.070 | `Seq Scan on universities` (3 seeded platforms) | 1 |
| Q10 Expiring passports (6 mo) | 0.142 | `Seq Scan on students` (10 pages) | 75 |
| Q11 Monthly registration counts | 0.314 | `Seq Scan on students` (10 pages) | 200 |
| Q12 AI usage monthly spend | 0.049 | `Seq Scan on ai_usage` (empty table) | 0 |

- [x] **B7** (admin `"Santé du système"` page): built `/config/health` (admin-only, linked under Configuration in sidebar and tabs, FR/EN/AR + RTL + dark + 360 px). Shows last sync, last digest, sanitized recent job errors (`sanitizeHealthErrorMessage` proven by `tests/unit/module19-b7-health-sanitize.test.ts`), monthly AI spend vs budget, voice minutes, and DB-recorded storage size.
  - **2 external error monitoring options (waiting for owner yes — nothing installed):**
    1. **Sentry**: Free Developer plan = **$0/mo** (1 user, 5,000 errors/mo, email-only alerts); Team = **$29/mo** ($26/mo annual, unlimited users, 50,000 errors/mo, Slack/webhooks). Best dedicated error grouping & Next.js stack traces.
    2. **Better Stack**: Free tier = **$0/mo** (10 uptime monitors, 100,000 exceptions/mo, 90-day retention, 3 GB logs/mo via Sentry-compatible SDK); paid tiers from **~$24–$29/mo**. Combines uptime monitoring + error tracking.
    *(Checked 2026-12-25.)*
- [x] **B8** (backups & restore): wrote step-by-step **`docs/restore.md`** noting Supabase Pro daily backups exclude Storage objects, with 2 encrypted EU Storage backup proposals (waiting for owner yes):
  1. **Backblaze B2 — EU Central (Amsterdam)**: **$0.00695/GB/mo** (10 GB free; 5–20 GB ≈ **\$0–\$0.14/mo**). Recommended for encrypted cold backups (`rclone crypt` / `age`).
  2. **Cloudflare R2 — EU jurisdiction**: **$0.015–$0.0185/GB/mo** (10 GB free; egress $0; 5–20 GB ≈ **\$0–\$0.37/mo**).
- [x] **B9** (security pass):
  - `tables_without_rls = 0` (every table in `public` has RLS enabled).
  - `public_buckets = none` (`student-files` and `pdf-templates` both `public = false`).
  - Found default PostgreSQL `PUBLIC`/`anon` execute grants on helper/internal functions (`_dashboard_core_payload`, `is_admin`, etc.); added migration `20261225030100_module19_revoke_anon_functions.sql` (not pushed to dev DB). **Correction (Module 19 fixes)**: the earlier check (`anon_exec_helpers = 0`) only counted **14 listed helper functions**, NOT every non-extension function in `public`. Module 19 fixes added `20261225040000_module19_lock_all_functions_and_health_rpc.sql` (local Postgres 17.12 only) revoking `EXECUTE` from `PUBLIC`/`anon` on **all** non-extension `public` functions plus global + schema `ALTER DEFAULT PRIVILEGES`.
  - Security headers verified in `next.config.ts` (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`).
  - **`npm audit --omit=dev`**: **4 high severity vulnerabilities** in transitive dependency chain `mailparser@3.15.5` → `html-to-text` → `htmlparser2` → `domutils <= 4.0.2` (DoS advisories). Fix requires bumping `mailparser` to `3.15.11` (held pending owner approval).
  - **Git history secret scan (90 commits scanned)**: **2 hits, both synthetic placeholder test fixtures in `tests/unit/ai-sensitive-guard.test.ts`** (commits `419e8f8` pattern `anthropic_key`, `50bba08` pattern `groq_key`). **Zero real secrets found.**
  - **NOT CHECKED directly in Supabase dashboard** (requires owner console check): public sign-up toggle and Auth password minimum length on cloud project (documented as checklist steps in `docs/go-live.md`).
- [x] **B10** (`docs/go-live.md`): written in simple French with checkboxes, one action per line, exact order 1–9, with prices re-checked **2026-12-25** (Supabase Pro from **$25/mo**, Vercel Pro **$20/mo** 1 seat, AI budget **$10/mo** ≈ **$55/mo HT**).

## 4. Screenshots (Visually Inspected)
- `docs/reports/module-19/health-fr-desktop.png` — FR desktop light: single `<ConfigSectionNav />`, active `"Santé du système"` sidebar link, 4 balanced KPI cards, storage summary, and clean empty errors state.
- `docs/reports/module-19/health-dark-desktop.png` — FR desktop dark: crisp contrast on `#131c2e` / `#0b1120` surfaces, zero light leaks.
- `docs/reports/module-19/health-ar-mobile.png` — AR RTL 390 px mobile (dark mode captured after toggle): clean stacked layout, RTL alignment, logo-only mobile header, zero overflow.

## 5. Questions Needing Your Yes
1. **Bump `mailparser` (`3.15.5` → `3.15.11`)** to fix the 4 high-severity `domutils` advisories flagged by `npm audit`?
2. **Apply the 3 new migrations** (`20261218010050_seed_agency_config_data.sql`, `20261225030000_module19_job_locks.sql`, `20261225030100_module19_revoke_anon_functions.sql`) to the dev DB `qefnicuuhtnakbuiujuq` now, or wait until the fresh production project?
3. **Retention rule for decision-linked emails**: currently `/api/jobs/retention?dryRun=1` runs nightly in dry-run and skips all emails linked to `email_ai_changes`, `student_tasks.source_email_id`, `review_status = 'confirmed'`, or decision categories (`acceptance`, `refusal`, `interview_invitation`, `visa_update`, `refund`). Should those stay forever (or expire e.g. 3–5 years after student archiving)?
4. **Error monitoring choice (B7)**: Sentry ($0 free / $29 Team) vs Better Stack ($0 free / ~$24–$29)?
5. **Encrypted Storage backup choice (B8)**: Backblaze B2 EU Central ($0.00695/GB/mo, 10 GB free) vs Cloudflare R2 EU ($0.015–$0.0185/GB/mo, 10 GB free)?
6. **Confirm public sign-up is disabled & Auth password policy** on the Supabase dashboard (and remember to make the GitHub repo private & disable Vercel auto-add committers before go-live).
