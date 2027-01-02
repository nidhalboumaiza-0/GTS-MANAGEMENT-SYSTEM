# Module 20D Report — Student Portal, Statistics, Emails & Assistant

Date: 2027-01-02  
Branch: `master`  
Development database: `qefnicuuhtnakbuiujuq`

## 1. Summary

Extended the rest of GTS Management to understand vocational training centres (`universities.kind = 'training_center'`) and student study paths (`university`, `training_center`, `both`):
- **Student portal**: parameterless `portal_*` RPCs now expose read-only `studyPath` and per-application `institutionKind` with strict Zod `.strict()` allowlists and zero internal fields (`visa_notes`, `source_urls`, internal notes, agency history, `application_visa_risk_acknowledged` never sent). Neutral wording and staff preview breakdown updated in FR/EN/AR.
- **Dashboard, statistics, exports & super admin**: added `by_study_path` (explaining `"both"` is counted once in totals), institution-kind filter (`all` / `university` / `training_center`) on Statistics → Applications, `top_centres`, `top_domains`, kept `universities` counts strictly non-training-centre everywhere, updated CSV exports, and added `trainingCentresCount` to super admin catalog analytics.
- **Emails**: included training centres in domain lookup/matching (`loadMatchingLookups`, `findMatchingAppForAssign`, `loadUniversityDomainSets`), backfilled `universities.email_domains` for 229 centres idempotently (skipping public mail providers and `.tn`), implemented the **shared-domain trap guard** (multiple owners → NEVER auto-link purely from domain), and updated classifier/matcher prompts for training contracts, interviews, and registration confirmations.
- **Assistant**: added read-only `search_training_centres` (max 8 rows) and `get_training_centre` tools using the caller's Supabase session (RLS enforced), with `"non confirmé"` / `"non communiqué"` labels, never promising a visa, `untrustedNotes` wrapped in `<untrusted_data>`, extended scope guard (`centres de formation`, `alternance`, `Ausbildung`, `BTS`, `CAP`, `مراكز التكوين`), and added `institutionKind` to `get_student_file` / `list_applications`.
- **Command palette & activity log**: added `trainingCentresGroup` (`Briefcase` icon, `/training-centres/[id]` link, `/training-centres` page entry) and routed `training_center` activity log links to `/training-centres/[id]`. PDF form field mappings were left untouched.

## 2. Files Created, Changed, and Migrations Added

### Migration
- `supabase/migrations/20270102160000_module20d_portal_stats_emails_assistant.sql`
  - Updated `_build_portal_home_payload`, `_build_portal_applications_payload`, `_build_portal_profile_payload` (read-only `studyPath`, `institutionKind`, agency-scoped `student_portal_contact_text`).
  - Updated `get_admin_dashboard_data` (`by_study_path`, `applications.by_kind`, pure `applications.by_university`, `applications.by_training_centre`).
  - Updated `_stats_overview` (`by_study_path`), replaced `_stats_applications` (6-arg with `p_institution_kind default 'all'`, `by_kind`, pure `top_universities`, `top_centres`, `top_domains`), and replaced `get_statistics_data` (9-arg with `p_institution_kind default 'all'`).
  - Added `search_training_centres_for_assistant` (`security invoker`, max 8 rows, explicit revoke from `public, anon`, grant to `authenticated`).

### Scripts & Shared Pure Helpers
- `src/features/emails/domain-safety.ts` (new — pure domain helpers shared between server & CLI, no `server-only`)
- `scripts/backfill-training-center-domains.ts` (new — idempotent `--dry-run` / `--yes` backfill for `universities.email_domains` on training centres)

### Student Portal
- `src/features/student-portal/schemas.ts`
- `src/features/student-portal/components/portal-applications-view.tsx`
- `src/features/student-portal/components/portal-home-view.tsx`
- `src/features/student-portal/components/portal-profile-view.tsx`
- `src/features/student-portal/components/student-portal-account-card.tsx`

### Dashboard, Statistics, Exports & Super Admin
- `src/features/dashboard/types.ts`
- `src/features/dashboard/queries.ts`
- `src/features/dashboard/components/dashboard-charts.tsx`
- `src/features/statistics/types.ts`
- `src/features/statistics/period.ts`
- `src/features/statistics/mappers.ts`
- `src/features/statistics/queries.ts`
- `src/features/statistics/export-csv.ts`
- `src/features/statistics/components/statistics-view.tsx`
- `src/features/statistics/components/tab-overview.tsx`
- `src/features/statistics/components/tab-applications.tsx`
- `src/features/super-admin/types.ts`
- `src/features/super-admin/analytics-queries.ts`
- `src/features/super-admin/components/super-admin-platform-health-strip.tsx`

### Emails & AI
- `src/features/emails/domain-sets.ts`
- `src/features/emails/matching.ts`
- `src/features/emails/sync.ts`
- `src/features/emails/actions.ts`
- `src/features/emails/ai/catalog-university-match.ts`
- `src/features/emails/ai/classifier.ts`
- `src/features/emails/ai/classify-helpers.ts`
- `src/features/emails/ai/match-job.ts`
- `src/features/emails/ai/normalize-proposals.ts`

### Assistant
- `src/features/assistant/tools/training-centre-tools.ts` (new)
- `src/features/assistant/tools/registry.ts`
- `src/features/assistant/tools/student-tools.ts`
- `src/features/assistant/chat/chat-tools.ts`
- `src/features/assistant/chat/scope-guard.ts`
- `src/features/assistant/chat/prompt-builder.ts`

### Command Palette, Activity & i18n
- `src/features/students/search-actions.ts`
- `src/features/students/components/command-palette-helpers.tsx`
- `src/features/students/components/command-palette-rows.tsx`
- `src/features/students/components/command-palette.tsx`
- `src/features/activity/format-activity.ts`
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`

### Tests
- `tests/unit/module20d-emails-assistant.test.ts` (new — 8 unit tests)
- `tests/rls/module20d-portal-stats-assistant.test.ts` (new — 3 live DB/RLS tests)
- `tests/unit/module16-notes-builder.test.ts` (updated tool registry count 15 → 17)

### Module 20A Reader Isolation Table — Final Status

| Reader / Function | File | Status in 20D |
|---|---|---|
| `getExplorerHome` / `buildFilteredCountryQuery` / `getCountryUniversities` / `getStudyFieldsIndex` / `getSpecialtyCatalog` | `src/features/universities/queries-explorer.ts` | Intentionally universities-only (training centres have their own `/training-centres` Explorer from Module 20B) |
| `getUniversityDetail` / `getFavouriteUniversities` / `getCompareUniversitiesData` / `getUniversityPickerOptions` | `src/features/universities/queries.ts` | Intentionally universities-only (centres use Module 20B Explorer) |
| `getUniversityReportsAdmin` | `src/features/universities/queries.ts` | Shows both (report target names) |
| `fetchCatalogReferences` / `loadImportContext` / `extractUniversityFromTextAction` / `persistDraftExtras` | `src/features/universities/{queries-helpers,importer,ai-actions,draft-extras-persistence}.ts` | Intentionally universities-only (centres have their own importer/editor) |
| `fetchCascadeCountryCatalog` / `buildSuggestedUniversities` | `src/features/applications/{queries-helpers,queries-suggested}.ts` | Already updated in Module 20C for `study_path` |
| `fetchPlatforms` | `src/features/applications/queries-helpers.ts` | Intentionally platforms-only (`kind = 'platform'`) |
| `getStudentApplicationsData` | `src/features/applications/queries.ts` | Shows both |
| `runUniversitiesHitQuery` → `runCatalogHitQuery` | `src/features/students/search-actions.ts` | **Updated in 20D** — returns both `universities` and `trainingCentres` groups with separate icons & links |
| `fetchStudentsSearchBundle` | `src/features/students/search-queries-helpers.ts` | Kept university filter list pure; `studyPath` filter covers students |
| `getStudentFormOptions` | `src/features/students/queries.ts` | Updated in Module 20C for `study_path` |
| `loadUniversityDomainSets` | `src/features/emails/domain-sets.ts` | **Updated in 20D** — includes training centres |
| `findMatchingAppForAssign` | `src/features/emails/actions.ts` | **Updated in 20D** — includes training centres (with shared-domain trap guard) |
| `loadMatchingLookups` | `src/features/emails/sync.ts` | **Updated in 20D** — includes training centres (with shared-domain trap guard) |
| `fetchExtraPlatformRows` | `src/features/super-admin/analytics-queries.ts` | **Updated in 20D** — keeps `universitiesCount` pure and adds `trainingCentresCount` |
| `fetchFilterOptions` (`levels`) | `src/features/statistics/queries.ts` | **Updated in 20D** — includes `formation_pro` so vocational students can be filtered |
| `fetchCommonRefs` / `loadImportRefContext` | `src/features/visa-scholarships/{queries,importer-shared}.ts` | Intentionally universities-only (scholarships & visa rules are not attached to training centres) |
| `search_catalog_for_assistant` (SQL) | `supabase/migrations/20270101150000_module20a_training_centers.sql` | Kept universities-only; added dedicated `search_training_centres_for_assistant` in 20D |
| Application/stats/portal joins on `applications.university_id` (SQL) | `20270102160000_module20d_portal_stats_emails_assistant.sql` | **Updated in 20D** — pure university lists, separate centre lists, `by_study_path`, `institutionKind` |
| `suggestions-queries.ts` / `suggestions-apply.ts` | `src/features/universities/` | Both (by explicit entity ID) |
| `notes-builder.ts`, `queries-to-check.ts`, `pdf-forms/*` | `assistant`, `emails`, `pdf-forms` | Read existing applications; PDF field mappings untouched |

## 3. Commands Run & Real Results

- `npx vitest run tests/unit/sql-audit-regression.test.ts`: **3/3 passed** (exit 0).
- `npx --no-install supabase db push --dry-run --remote`: **Exit 0** — targeted `qefnicuuhtnakbuiujuq`, only `20270102160000_module20d_portal_stats_emails_assistant.sql`.
- `npx --no-install supabase db push --remote --yes`: **Exit 0** — applied `20270102160000_module20d_portal_stats_emails_assistant.sql`.
- `npx tsx scripts/backfill-training-center-domains.ts --dry-run`: **Exit 0** — `totalCentres: 243, updated: 229, unchanged: 0, skippedEmpty: 14, sharedDomainCount: 12`.
- `npx tsx scripts/backfill-training-center-domains.ts --yes` (Run 1): **Exit 0** — `updated: 229, unchanged: 0, skippedEmpty: 14`.
- `npx tsx scripts/backfill-training-center-domains.ts --yes` (Run 2): **Exit 0** — `updated: 0, unchanged: 229, skippedEmpty: 14` (idempotent).
- `npx eslint --max-warnings 0 ...` (all touched/created files): **Exit 0** (0 errors, 0 warnings).
- `npm run typecheck`: **Exit 0** (`next typegen && tsc --noEmit` clean).
- `npx vitest run tests/unit/module20d-emails-assistant.test.ts tests/unit/sql-audit-regression.test.ts tests/unit/messages.test.ts tests/unit/translation-namespaces.test.ts tests/unit/placeholders.test.ts`: **Passed**.
- `npx vitest run tests/rls/module20d-portal-stats-assistant.test.ts`: **3/3 passed** (`46.2s`, live cloud DB).
- `npx vitest run tests/rls/training-centers-module20a.test.ts`: **4/4 passed** (`44.6s`, live cloud DB).
- `npx vitest run --testTimeout=90000 tests/rls/stage7-portal-security.test.ts`: **6/6 passed** (`51.9s`, live cloud DB; first run timed out at 30s default while running concurrently with 2 other live RLS suites).
- `npx vitest run tests/unit/module16-notes-builder.test.ts` (after updating expected tool count 15 → 17): **4/4 passed**.
- Full unit suite `npx vitest run tests/unit/`: **63/66 test files passed (241/244 tests)** before updating `module16-notes-builder.test.ts`. Remaining 2 failures are **pre-existing** outside Module 20D scope (see Section 7).
- `npm run build`: **Exit 0** — compiled in 92s, TypeScript finished in 20.0s, **165/165 static pages generated**.

## 4. "Done When" Checklist

- [x] Portal shows neutral/correct wording (`Université` / `Centre de formation`) and read-only `studyPath` on profile/home (`portal-applications-view.tsx`, `portal-profile-view.tsx`, `portal-home-view.tsx`, `messages/{fr,en,ar}.json`)
- [x] Portal security: strict allowlist schemas reject `visaNotes`, `acknowledgedVisaRisk`, `sourceUrls`; live test verifies zero internal fields & zero cross-student access (`module20d-emails-assistant.test.ts`, `module20d-portal-stats-assistant.test.ts`, `stage7-portal-security.test.ts` 6/6)
- [x] "View as student" preview updated with `studyPath` and university/centre breakdown (`student-portal-account-card.tsx`)
- [x] Dashboard, statistics, CSV exports, super admin updated with `by_study_path` (with `"both"` counted once hint), `all`/`university`/`training_center` filter, `top_centres`, `top_domains`, and pure university counts (`module20d-portal-stats-assistant.test.ts` verified against direct SQL)
- [x] Emails include training centres; `email_domains` backfilled idempotently for 229 centres (14 skipped empty/public/tn); shared-domain trap guard blocks auto-linking on all 12 shared domains (`escolas.turismodeportugal.pt`, `turismodeportugal.pt`, `educa.madrid.org`, `hibb.hamburg.de`, `cesurformacion.com`, `s3.ismb.ro`, `medac.es`, `educa2.madrid.org`, `ilerna.es`, `xtec.cat`, `cordonbleu.edu`, `scoalafeg.ro`)
- [x] Classifier & matcher prompts cover training centres, training contracts, interviews, and registration confirmations with `<untrusted_email>` framing
- [x] Assistant read-only tools `search_training_centres` (max 8) and `get_training_centre` enforce RLS, `"non confirmé"`, `"non communiqué"`, never promise a visa, wrap `untrustedNotes`, scope guard covers vocational terms, and student tools return `institutionKind`
- [x] Command palette shows training centres with `Briefcase` icon and `/training-centres/[id]` link
- [x] Activity log links `training_center` entities to `/training-centres/[id]`; PDF mappings left untouched
- [x] Every line of Module 20A reader table completed or explained (Section 2)
- [x] ESLint (0 warnings), typecheck, build, and Module 20D unit + live RLS tests pass

## 5. Skills Used

- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py`):
  - `"analytics filter tabs dashboard metric card tooltip" --domain ux` → used `flex-wrap` reflow on `InstitutionKindFilterStrip` and study-path hint captions.
  - `"command palette search badge minimal" --domain style` → minimal semantic borders, flat badges, `Briefcase` vs `Building2` distinction, `dir="auto"` bidi safety.

## 6. Differences from SPEC & Decisions Taken

- Kept `search_catalog_for_assistant` strictly university-only and added a dedicated `search_training_centres_for_assistant` RPC (plus `get_training_centre` tool) so university queries never accidentally mix in vocational centres and vice versa.
- Left `pdf-forms/*` untouched as required (no PDF field mapping changed).
- Reused `universities.email_domains` with `scripts/backfill-training-center-domains.ts` and shared `src/features/emails/domain-safety.ts` so CLI and server share identical domain filtering rules.
- Note on `BarChartCard`: does not accept a `description` prop, so the `"both"` counted-once explanation is rendered as a crisp caption directly under the study-path chart instead of modifying the shared chart primitive.

## 7. Problems, Known Limits & Open Questions

- **Pre-existing unrelated unit test failures (not introduced by Module 20D)**:
  - `tests/unit/module19-part-a.test.ts` (`A7: persistDraftExtras`): mock supabase client lacks `.neq()` added during Module 20A in `src/features/universities/draft-extras-persistence.ts`.
  - `tests/unit/theme-and-contrast.test.ts` (`zero hard-coded colors`): flags pre-existing SaaS branding hex values in `src/lib/branding/colors.ts`, `src/features/branding/components/brand-color-picker.tsx`, and `src/features/super-admin/*`. Zero violations in Module 20D files.
- **Pre-existing Supabase CLI `db:types` HTTP 403**: `database.types.ts` was not edited by hand; narrow `.bind(supabase)` typed wrappers are used for new RPC signatures and `training_center_details` reads.
- **Playwright E2E tests**: Not re-run in this turn (no changes to existing E2E routes outside Module 20D additions; Module 20E will execute final end-to-end verification).

## 8. Manual Steps Required

None. Migration `20270102160000_module20d_portal_stats_emails_assistant.sql` and `email_domains` backfill (229 centres) are already applied to development project `qefnicuuhtnakbuiujuq`.

## 9. How to Test Yourself

1. Open `/dashboard` as Admin → verify **"Étudiants par parcours"** (with `"Les deux"` counted-once note) and **"Principaux centres de formation"** cards, every bar clickable.
2. Open `/statistics?tab=applications` → toggle **Tous / Universités / Centres de formation** and verify pure university table, top centres table, and top domains chart; click **Export CSV**.
3. Press `Ctrl+K` → search a training centre name (e.g., `CFA` or `42`) → verify separate **Centres de formation** group with briefcase icon linking to `/training-centres/[id]`.
4. Open a student with `study_path = 'both'` → click **"Aperçu espace étudiant"** to see the university/centre breakdown; sign in as student to check `/portal/applications` badges and read-only `/portal/profile` study path.
5. In `/assistant`, ask about a training centre with unclear visa/tuition (verify `"non confirmé"` / `"non communiqué"` and no visa promise).
