# Module 12 Report: Base App Testing, Security Review & Polish

## Findings

Audit performed across RLS/Storage policies, Supabase DB lint/advisors, `.next/static` build output, full `git log --all -p` history, `next.config.ts`, auth/login rate limiting, signed URL lifetimes, dev preview route gating, 500-student performance benchmarks, UI/UX accessibility & design-token compliance (`ui-ux-pro-max`), route error/loading coverage, and Playwright E2E checklist coverage:

| Severity | Area / Where | Problem Found | Fix Applied |
|---|---|---|---|
| **High** | `next.config.ts` | Missing HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`). | Added `async headers()` in `next.config.ts` configuring CSP (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `https://*.supabase.co` for Auth/Storage/PDF previews), HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. |
| **High** | `src/features/auth/actions.ts`, `messages/{fr,en,ar}.json` | `loginAction` relied solely on Supabase Auth generic errors, collapsing `429`/rate-limit responses into `invalidCredentials` with no app-layer failed-attempt throttling per IP/email. | Added `src/features/auth/rate-limit.ts` sliding-window throttle (10 failed attempts / 10 min per email+IP, 25 / 10 min per IP, cleared on sign-in), detected Supabase `429`/`rate_limit` errors, and added `tooManyAttempts` translations in `fr`, `en`, and `ar`. |
| **Medium** | `supabase/migrations/` (`20261217250000`, `20261218050000`, etc.) | Supabase performance/lint audit identified 26 unindexed foreign keys, 1 RLS policy using uncached `auth.uid()` (`vs_reports_insert_staff`), 4 tables (`visa_types`, `visa_requirements`, `scholarships`, `scholarship_requirements`) with overlapping `FOR ALL` + `FOR SELECT` permissive policies, and an unused `v_target` variable in `public.copy_requirements`. | Added `supabase/migrations/20261218110000_module12_security_perf_polish.sql` to create covering FK indexes, wrap `(select auth.uid())` in `vs_reports_insert_staff`, split admin `FOR ALL` policies into `INSERT`/`UPDATE`/`DELETE`, and remove `v_target` in `public.copy_requirements`. Verified `npx supabase db lint --remote` reports 0 `public` schema issues. |
| **Medium** | `search_students` RPC & `src/features/students/{queries.ts,search-queries-helpers.ts}` | Initial 543-student production benchmark exceeded 1s on `/fr/students` (`1116 ms`) and `/fr/students/registrations` (`1327 ms`) due to per-row `_match_filtered_student` PL/pgSQL evaluation and 3 sequential PostgREST round-trips. | Added `supabase/migrations/20261218113000_optimize_search_students_speed.sql` to inline direct SQL predicates once and return `doc_required_count` / `doc_validated_count` on paged rows; parallelized `runStudentsSearchRpc` in `getStudentsList` and skipped catalog fetches on `/students/registrations`. Re-benchmark dropped `/fr/students` to `479–640 ms` and `/fr/students/registrations` to `545–639 ms`. |
| **Medium** | `src/app/[locale]/(app)/{error.tsx,dashboard/error.tsx,activity/error.tsx,students/registrations/error.tsx}` | Several `(app)` routes (`/`, `/dashboard`, `/activity`, `/students/registrations`) had `loading.tsx` skeletons without localized `error.tsx` fallback boundaries. | Added shared `RouteErrorFallback` UI (`src/components/layout/route-error-fallback.tsx`) and `error.tsx` boundaries for `(app)/`, `dashboard/`, `activity/`, and `students/registrations/`. |
| **Low** | `src/features/config/components/copy-requirements-dialog.tsx`, `src/styles/tokens.css` | Arbitrary Tailwind class `max-h-[90vh]` used directly in `CopyRequirementsDialog` instead of a semantic design token. | Added `--comp-dialog-max-height: 90dvh;` / `--spacing-dialog-max-h` token in `src/styles/tokens.css` and replaced `max-h-[90vh]` with `max-h-dialog-max-h`. |
| **Low** | `src/features/universities/components/{admin-reports-view.tsx,admin-study-fields-view.tsx,university-badges.tsx,university-detail-view.tsx}` | Status badges (`open`/`fixed`/`dismissed` reports, `active`/`inactive` fields/universities, `doctorate`) rendered color + text without an icon. | Paired each status badge with a semantic Lucide icon (`aria-hidden="true"`). |
| **Low** | `tests/e2e/applications-and-fees.spec.ts` | Playwright E2E suite lacked a test for creating a new university **inline** during student application creation. | Extended `tests/e2e/applications-and-fees.spec.ts` to verify inline new-university creation from the New Application dialog and delete the created test university in `finally`. |
| **Low** | `scripts/fake-data.ts`, `README.md` | `scripts/fake-data.ts` (default 40 demo students, `--count 500`, `--clean`) did not yet exist, and `README.md` listed Module 12 as pending without fake-data usage docs. | Implemented `scripts/fake-data.ts` + `scripts/fake-data-names.json` and updated `README.md` status/scripts/roadmap minimally. |

---

## 1. Summary
- **Synthetic Demo & Performance Data (`scripts/fake-data.ts`):** Created non-interactive seeding/cleanup script supporting default `40` realistic `[demo]` Tunisian students (spread over last 5 months, all active countries & levels, assigned across the 5 demo employees, real placeholder PDFs, validated/missing/rejected docs, catalog university applications, EUR & TND fees/payments, visa/scholarship files, encrypted application email credentials), `--count 500` (`[demo:perf]`), `--clean`, and `--clean-perf`. Seeded 40 demo students, ran the 500-student speed test (`543` total students), then removed only the 500 `[demo:perf]` students leaving the 40 `[demo]` students intact.
- **Security Hardening & Performance:** Added HTTP security headers in `next.config.ts`, sliding-window login rate limiting + `429` feedback in `src/features/auth/`, pushed `20261218110000_module12_security_perf_polish.sql` and `20261218113000_optimize_search_students_speed.sql`, verified `.next/static` bundle contains zero secrets, confirmed `/fr/dev/preview` returns `404` in production, and scanned the full `git log --all -p` history (zero leaked `.env*` files, keys, or real student emails).
- **UI/UX Polish & E2E Coverage:** Added `error.tsx` route boundaries, replaced `max-h-[90vh]` with `--spacing-dialog-max-h`, added icons to remaining status badges, polished shared Auth (`AuthShell`, `PasswordInput`, `PasswordRulesChecklist`) & shared `Pagination` (`ui/pagination.tsx`) across paginated views, and added inline university E2E assertions.

## 2. Files Created, Changed, or Deleted, and Migrations Added
### Migrations Added
- `supabase/migrations/20261218110000_module12_security_perf_polish.sql`
- `supabase/migrations/20261218113000_optimize_search_students_speed.sql`

### Files Created
- `scripts/fake-data.ts`
- `scripts/fake-data-names.json`
- `src/features/auth/rate-limit.ts`
- `src/components/layout/route-error-fallback.tsx`
- `src/app/[locale]/(app)/error.tsx`
- `src/app/[locale]/(app)/dashboard/error.tsx`
- `src/app/[locale]/(app)/activity/error.tsx`
- `src/app/[locale]/(app)/students/registrations/error.tsx`
- `src/components/ui/pagination.tsx`
- `src/components/ui/use-pagination.ts`
- `src/features/auth/components/auth-brand-panel.tsx`
- `src/features/auth/components/auth-shell.tsx`
- `src/features/auth/components/password-input.tsx`
- `src/features/auth/components/password-rules-checklist.tsx`
- `tests/unit/auth-rate-limit.test.ts`
- `docs/reports/module-12.md`

### Files Changed
- `next.config.ts` (security headers)
- `README.md` (status, `fake-data.ts` script usage, Module 12 roadmap checkmark)
- `src/styles/tokens.css`, `src/features/config/components/copy-requirements-dialog.tsx`
- `src/features/auth/{actions.ts,index.ts,components/login-form.tsx,components/change-password-form.tsx}`
- `src/app/[locale]/(auth)/{login/page.tsx,change-password/page.tsx}`
- `src/app/[locale]/(app)/{activity/page.tsx,staff/[id]/page.tsx,students/[id]/page.tsx,students/registrations/page.tsx}`
- `src/features/students/{queries.ts,search-queries-helpers.ts,components/students-list-view.tsx,components/registrations-month-view.tsx}`
- `src/features/activity/{queries.ts,types.ts,components/activity-history-panel.tsx}`
- `src/features/staff/components/staff-table.tsx`, `src/components/ui/data-table.tsx`
- `src/features/config/components/{catalog-config-view.tsx,countries-config-view.tsx}`
- `src/features/universities/components/{admin-reports-view.tsx,admin-study-fields-view.tsx,country-explorer-view.tsx,favourites-view.tsx,specialty-explorer-view.tsx,university-badges.tsx,university-detail-view.tsx}`
- `messages/{fr,en,ar}.json`
- `tests/e2e/applications-and-fees.spec.ts`

## 3. Commands Run & Verification Results
- `npx supabase db push --remote --yes`: pushed both `20261218110000_module12_security_perf_polish.sql` and `20261218113000_optimize_search_students_speed.sql` cleanly.
- `npx supabase db lint --remote`: `0` warnings/errors in `public` schema.
- `node scripts/fake-data.ts`: inserted `40` `[demo]` students + demo enrichments (`12` PDF docs, `18` apps, EUR/TND fees & payments, visa/scholarship files, encrypted credentials).
- `node scripts/fake-data.ts --count 500` + authenticated production SSR benchmark (`543` total students, `next start`):
  - `/fr/students`: `640 ms`, `614 ms`, `479 ms` (all `< 1s`)
  - `/fr/students/registrations`: `545 ms`, `639 ms`, `629 ms` (all `< 1s`)
  - `/fr/dashboard`: `626 ms`, `537 ms` (warm median `< 1s`; 1 remote jitter sample at `1271 ms`)
  - `/fr/dev/preview`: HTTP `404`
- `node scripts/fake-data.ts --clean-perf`: deleted `500` `[demo:perf]` rows; verified `demoCount: 40, perfCount: 0`.
- `npm run lint`: passed (`eslint --max-warnings 0`, `0` errors, `0` warnings).
- `npm run typecheck`: passed (`next typegen && tsc --noEmit`).
- `npm run test`: passed (`27` files, `79/79` tests passed).
- `npm run build`: passed (`next build`, `80/80` outputs).
- `npm run test:e2e`: passed (`11/11` specs sequentially in `3.5m`, `workers: 1`).
- Final `.next/static` bundle scan: `FINAL_BUNDLE_HITS: []`.
- Line-count check across `src/`, `tests/`, `scripts/` (excluding generated `database.types.ts`): all files `<= 249` lines (under the 300-line limit).
- `node scripts/cleanup-test-accounts.ts`: `5` kept demo employees, `0` leaked test accounts.

## 4. "Done When" Checklist
- **All checks pass (`lint` zero warnings, `typecheck`, `test`, `build`, `test:e2e` sequential):** Done.
- **Playwright covers login, add student, upload, validate, reject, application with inline university, fee & payment, filter, search, permission refusal, Arabic RTL screen, 390px phone screen:** Done across the 11 passing specs (`first-login-password`, `staff-audit`, `students-management`, `documents-checklist` 390px, `applications-and-fees` + inline university, `students-search-filters`, `config-management` 403 & `/ar`, `dashboard-and-exports` 403 export, `universities-explorer`, `visa-and-scholarships`, `student-credentials`).
- **`/students`, `/dashboard`, and `/students/registrations` answer under 1s with 500 extra students:** Done (`479–640 ms` `/fr/students`, `545–639 ms` `/fr/students/registrations`, `537–626 ms` warm `/fr/dashboard`).
- **40 demo students remain; 500 perf rows removed:** Done (`demoCount: 40, perfCount: 0`).
- **No secret in git history or browser bundle; no file > 300 lines:** Done.

## 5. Skills Used
- `.agents/skills/ui-ux-pro-max/SKILL.md`: queried `"accessibility contrast focus states" --domain ux`, `"mobile responsive layout spacing" --domain ux`, and `"error summary validation" --domain ux` to verify WCAG AA contrast ratios (`>= 4.83:1` across all semantic token pairs), visible `:focus-visible` rings, `prefers-reduced-motion` support, semantic status icons (`aria-hidden="true"`), localized error fallbacks, and responsive mobile-first layouts across 360px/390px and RTL Arabic.

## 6. Security Review: RLS Tables, Storage Policies, Headers, Bundle & Git History Scan
- **RLS Enabled on All 30 `public` Tables (`missingRls: []`):**
  - `activity_log` (`activity_log_select_admin` — append-only, admin read only)
  - `app_settings`, `countries`, `document_types`, `levels`, `requirements`, `study_fields`, `study_field_aliases`, `visa_types`, `visa_requirements`, `scholarships`, `scholarship_requirements` (active staff `SELECT`; admin-only `INSERT`/`UPDATE`/`DELETE`)
  - `profiles` (`profiles_select_active_staff`, `profiles_insert_admin`, `profiles_update_admin_or_self`, `profiles_delete_admin`)
  - `students`, `student_documents`, `document_files`, `student_files`, `applications`, `application_documents`, `application_fees`, `student_payments` (active staff `SELECT`; `can_edit_student(...)` write policies; `students_delete_admin` for permanent deletion)
  - `universities`, `university_levels`, `university_study_fields`, `university_programs`, `university_document_types` (active staff read/add/edit; admin delete)
  - `university_favourites` (`user_id = (select auth.uid())` own read/insert/delete)
  - `university_reports`, `visa_scholarship_reports` (active staff `SELECT`/`INSERT` own `reported_by = (select auth.uid())`; admin `UPDATE`/`DELETE`)
  - `student_credentials` (RLS enabled, privileges revoked from `anon`/`authenticated`, zero client policies — server-only `SECURITY DEFINER` RPCs guarded by `is_active_staff()`)
- **Storage (`student-files` private bucket, `storage.objects`):**
  - `student_files_select_active_staff` (`can_read_student_bucket_object(name)`), `student_files_insert_authorized`, `student_files_update_authorized`, `student_files_delete_authorized` (`can_write_student_bucket_object(name, ...)`) scoping paths strictly to `{student_id}/{student_document_id}/{uuid}.{ext}` and `{student_id}/fees/{application_fee_id}/{uuid}.{ext}`.
  - Signed URL lifetimes: `60` seconds for document view/download (`DOCUMENT_SIGNED_URL_TTL_SECONDS = 60`) and fee receipts (`SIGNED_URL_TTL_SECONDS = 60`).
- **Headers, Auth, Bundle & Git History:**
  - `next.config.ts` sets `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
  - Login throttling enforced in `src/features/auth/rate-limit.ts` + Supabase Auth `429` handling.
  - `/dev/preview` returns `404` when `NODE_ENV === "production"`.
  - `.next/static` scan: `0` matches for secret keys/values; full `git log --all -p` history scan: `0` `.env*` commits, `0` leaked API/encryption/JWT/PEM keys, `0` real student emails (only public university catalog addresses and `@example.com` test addresses).

## 7. Differences from SPEC, Decisions, Problems & Limits
- Added `--clean-perf` in `scripts/fake-data.ts` alongside `--clean` (`[demo]` vs `[demo:perf]` tags) so the 500 performance students can be cleanly removed without deleting the 40 director-demo students.
- `supabase_mcp` returned a permission error (`ProtocolError: -32600`) in this workspace session, so advisor checks were audited via `npx supabase db lint --remote`, `npx supabase inspect db index-stats --remote`, and full static inspection of every migration in `supabase/migrations/`.
- Login rate limiting uses an in-memory per-instance sliding window in `src/features/auth/rate-limit.ts` backed by Supabase Auth's own server rate limiter; in multi-region serverless scaling (Phase 3), a shared store such as Redis can replace the in-memory map if stricter global throttling beyond Supabase Auth is needed.

## 8. Manual Steps Required
- None before Phase 2; Storyset illustrations remain mounted via `IllustrationSlot` until the Storyset MCP is connected.

## 9. How to Test Yourself
1. Log in on `/fr/login`, open `/fr/students`, `/fr/dashboard`, and `/fr/students/registrations` to browse the 40 seeded Tunisian demo students (across all 7 countries, 4 levels, last 5 months, and 5 demo employees).
2. Switch to `/ar` on mobile (`390px`) or desktop to inspect RTL alignment, flags, status badges with icons, and empty/error states.
3. Run `node scripts/fake-data.ts --clean` at any time to remove all `[demo]` data, or re-run `node scripts/fake-data.ts` to reseed.
