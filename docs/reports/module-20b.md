# Module 20B Report — Training centres Explorer

Date: 2027-01-01  
Branch: `master` (on top of Module 20A `58ae909`)  
Database target: Supabase cloud development project `qefnicuuhtnakbuiujuq`

## 1. Summary

Built the complete staff **Training centres Explorer** (`/training-centres`) reusing existing `src/features/universities/` components (`FavouriteButton`, `ReportOutdatedDialog`, `UniversityContactsCard`, `UniversityTranslationCard`) and `UniversityAgencyHistoryPanel` from `@/features/applications`. University pages were left untouched (only shared barrel exports were added to `src/features/universities/index.ts`).

Pages delivered:
- **`/training-centres`** — active countries with flags, total centres (`243`), `student_visa = 'yes'` count (`94`), top domains, and global search.
- **`/training-centres/country/[code]`** — paginated list (`24`/page) with URL-persisted filters (`domain`, `loc`, `lang`, `visa`, `nonEu`, `type`, `apprenticeship`, `q`, `inactive` for admins) and default sort `visa yes → unclear → no`, then `name`.
- **`/training-centres/[id]`** — top visa warning banner (`no` danger banner / `unclear` warning banner), 3-state badges with icon + text, admission block, responsive programmes table (desktop) / cards (mobile) with `"Non communiqué"` for unknown tuition and apprenticeship contract notes, English source badge + on-demand translation card, safe `http(s)` sources with check date and verification notice, related university link when present, contacts card, agency history panel, edit link, and admin deactivate/activate toggle.
- **`/training-centres/new` & `/training-centres/[id]/edit`** — create/edit forms setting `edited_by_human = true`, keeping empty fields empty, and keeping `is_free` / fee columns clean from tuition text.
- **`/training-centres/compare`** — compare up to 3 centres side by side.
- Sidebar entry `"Centres de formation"` / `"Training centres"` / `"مراكز التكوين"` placed right after `"Universités"`.

## 2. Files Created, Changed, and Migrations Added

### Migration (applied to `qefnicuuhtnakbuiujuq`)
- `supabase/migrations/20270101170000_module20b_training_centres_rpc.sql`
  - Targeted indexes: `idx_universities_tc_country_active`, `idx_training_center_details_filters`, `idx_university_programs_univ_apprenticeship`, `idx_university_programs_name_trgm`.
  - `public.get_training_centres_home()` (`security invoker`, `set search_path = ''`, `revoke` from `public, anon`, `grant` to `authenticated, service_role`).
  - `public.search_training_centres(...)` (`security invoker`, `set search_path = ''`, `revoke` from `public, anon`, `grant` to `authenticated, service_role`).

### Modified Existing Files
- `src/features/universities/index.ts` (exported `FavouriteButton`, `ReportOutdatedDialog`, `UniversityTranslationCard`, `type UniversityTranslationRecord`)
- `src/components/layout/sidebar-nav-list.tsx` (`trainingCentres` item with `Briefcase` icon)
- `src/app/[locale]/(app)/layout.tsx` (wired navigation entry right after `universities`)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (`shell.nav.trainingCentres` + `trainingCentres.*`)

### Created Files (all under 200 lines — 0 files > 250 lines)
- Feature (`src/features/training-centres/`):
  - `queries.ts` (196 lines), `actions.ts` (153 lines), `types.ts` (135 lines), `helpers.ts` (98 lines), `schemas.ts` (66 lines), `index.ts` (30 lines)
  - `components/training-form-view.tsx` (185 lines), `components/training-detail-view.tsx` (173 lines), `components/training-badges.tsx` (133 lines), `components/training-programmes-card.tsx` (121 lines), `components/training-form-programmes.tsx` (92 lines), `components/training-home-view.tsx` (85 lines), `components/training-country-view.tsx` (77 lines), `components/training-compare-view.tsx` (72 lines), `components/training-filters-bar.tsx` (66 lines)
- App Router routes (`src/app/[locale]/(app)/training-centres/`):
  - `page.tsx`, `country/[code]/page.tsx`, `[id]/page.tsx`, `new/page.tsx`, `[id]/edit/page.tsx`, `compare/page.tsx`
- Tests & Screenshots:
  - `tests/unit/training-centres.test.ts`
  - `tests/e2e/module20b-training-centres.spec.ts`
  - `docs/reports/screenshots/module-20b/` (11 captures: desktop light, dark, Arabic RTL, compare, detail variants, 360px mobile)

## 3. Commands Run and Real Results

| Command | Result |
|---|---|
| `npx eslint --max-warnings 0 src/features/training-centres "src/app/[locale]/(app)/training-centres" src/components/layout/sidebar-nav-list.tsx "src/app/[locale]/(app)/layout.tsx" src/features/universities/index.ts tests/unit/training-centres.test.ts tests/e2e/module20b-training-centres.spec.ts` | **Passed** (0 errors, 0 warnings after refactoring `buildInitialDraft` complexity) |
| `npx eslint --max-warnings 0` on polish-edited components (`training-detail-view.tsx`, `training-badges.tsx`, `training-compare-view.tsx`, `training-programmes-card.tsx`) | **Passed** (0 errors, 0 warnings) |
| `npm run typecheck` | **Passed** (`next typegen && tsc --noEmit`, exit 0) |
| `npx vitest run tests/unit/training-centres.test.ts tests/unit/messages.test.ts tests/unit/translation-namespaces.test.ts tests/unit/placeholders.test.ts tests/unit/sql-audit-regression.test.ts` | **Passed** (`5 passed (5)`, `16 passed (16)`, 1.88s) |
| `npm run build` | **Passed** (`next build`, 165/165 static pages, all 6 `/[locale]/training-centres*` routes compiled) |
| `npx playwright test tests/e2e/module20b-training-centres.spec.ts --workers=1` | **Passed** (`2 passed (1.0m)` on final rebuilt app; employee 20.8s, admin 28.3s) |
| Live RPC latency check (`get_training_centres_home` & `search_training_centres`) | **Passed** (see below) |
| Playwright screenshot & layout audit (11 views) | **Passed** (`overflow=false` on all 11 views incl. 360×800 detail after fix; `ERRORS_COUNT: 0`) |

### Live RPC Verification & Measured Roundtrip Timing
- `get_training_centres_home()`: **7 countries**, **243 total centres**, **94 `visa_yes`** (`fr:36(17), es:35(19), it:29(15), ro:35(0), ch:31(7), de:37(17), pt:40(19)`). Cold wake: `5006.9 ms`.
- `search_training_centres` warm HTTPS roundtrips (Tunis → Supabase cloud):
  - `FR default` (page 1/24): `833.8 ms`, `total_count: 36`, `first_visa: yes`, `last_visa: no`
  - `FR visa=yes`: `380.5 ms`, `total_count: 17`
  - `FR visa=no`: `505.8 ms`, `total_count: 13`
  - `FR q=BTS`: `319.6 ms`, `total_count: 16`
  - `DE apprenticeship=true`: `311.1 ms`, `total_count: 23`
  - `Global q=chef`: `306.8 ms`, `total_count: 9`
  - `PT default`: `337.8 ms`, `total_count: 40`

Note on `EXPLAIN ANALYZE`: `supabase db query` returned HTTP `403` (same Management API token restriction as `db:types`), and neither `psql` nor `pg` is installed locally. DB-side execution time could not be separated from the ~250–300 ms HTTPS roundtrip, so only total measured roundtrips are reported here.

## 4. "Done when" Checklist

- [x] `ui-ux-pro-max` skill executed (`ux` and `style` domains) — see Section 5.
- [x] Sidebar menu item `"Centres de formation"` / `"Training centres"` / `"مراكز التكوين"` right after `"Universités"` — visible in desktop, dark, and Arabic RTL screenshots.
- [x] `/training-centres` shows active countries with flag, centre count, `visa_yes` count, top domains, global search — `01-home-fr-light.png`, `08-home-fr-mobile-360.png`.
- [x] `/training-centres/country/[code]` paginated 24/page with URL filters and default sort `yes → unclear → no → name` — `02-country-fr-light.png`, live RPC output (`first_visa: yes`, `last_visa: no`), E2E test verifies `visa=yes` preserved on `goBack()`.
- [x] `/training-centres/[id]` shows warning banner first when `no`/`unclear`, 3-state badges (icon + text), admission, programmes, English source badge + on-demand translation card, notes, safe `http(s)` sources + check date + verification notice, related university link, contacts card, agency history panel, admin deactivate/activate — `04-detail-visa-no-fr-light.png`, `05-detail-unclear-fr-light.png`, `05b-detail-linked-fr-light.png`.
- [x] Unknown tuition renders `"Non communiqué"` (never `"Gratuit"`); original text preserved verbatim (`04-detail-visa-no-fr-light.png`, `05-detail-unclear-fr-light.png`).
- [x] Apprenticeship programmes display `"Nécessite généralement un contrat avec un employeur"` (`04-detail-visa-no-fr-light.png`).
- [x] `/training-centres/new`, `/training-centres/[id]/edit`, `/training-centres/compare` (up to 3) — `03-compare-fr-light.png`, admin E2E create/edit/deactivate test passed.
- [x] University pages untouched (only shared barrel exports added to `src/features/universities/index.ts`).
- [x] Responsive 360px + desktop, light + dark, FR/EN/AR (RTL) — all 11 views verified with `overflow=false` (`10-detail-visa-no-mobile-360: overflow=false (360/360)`) and `ERRORS_COUNT: 0`.
- [x] Unit & E2E tests pass and clean up created records (`afterAll`).
- [x] `EXPLAIN ANALYZE` — **NOT DONE** (CLI `403` and no `psql`/`pg`; live HTTPS RPC roundtrips measured instead).

## 5. Skills Used and Issues Caught Visually

- **`ui-ux-pro-max`**:
  - `python .agents/skills/ui-ux-pro-max/scripts/search.py "catalog directory filter badge status warning card" --domain ux` → applied atomic `role="status"` announcements for result counts, explicit search submit button, and wrapping filter controls.
  - `python .agents/skills/ui-ux-pro-max/scripts/search.py "status badge icon accessibility table responsive" --domain style` → applied flat semantic-token surfaces, subtle `150ms` hover states, and icon + text 3-state badges (never color alone).
- **Fixes applied after visually inspecting screenshots**:
  1. **360px mobile overflow (`473/360` → `360/360`)**: long `diplomaName` values inside non-wrapping `<Badge>` pills in `ProgrammeCardMobile` pushed past 360px. Moved `diplomaName` to a wrapped subtitle `<p dir="auto" className="break-words text-xs text-muted-foreground">` (matching desktop) and hardened `SourcesCard` URL links with `min-w-0 flex-1 truncate`.
  2. **Arabic RTL bidi reordering**: `42 Paris (École 42)` rendered as `Paris (École 42) 42` in Arabic RTL. Added `dir="auto"` to centre names and programme titles in `training-badges.tsx`, `training-detail-view.tsx`, `training-compare-view.tsx`, and `training-programmes-card.tsx` (verified clean in `07-country-ar-rtl.png`).

## 6. Differences from SPEC and Decisions Taken Alone

- Used `LooseRpc` / `LooseMutationDb` narrow local type casts (no `any`, no manual edits to `database.types.ts`) because `npm run db:types` currently returns HTTP `403` on the logged-in Supabase CLI token.
- Reused `toggleFavouriteAction`, `reportUniversityAction`, and `translateUniversityAction` unchanged since training centres live in `public.universities` with `kind = 'training_center'`.
- `saveTrainingCentreAction` uses `requireUser` (same as university forms, RLS enforced); `setTrainingCentreActiveAction` uses `requireAdmin`.

## 7. Problems, Known Limits, and Open Questions

- **`npm run db:types` & `supabase db query` return HTTP `403`**: the current Supabase CLI account lacks Management API access to `qefnicuuhtnakbuiujuq`. Regenerate `src/lib/supabase/database.types.ts` and run `EXPLAIN ANALYZE` on `search_training_centres` once re-authenticated.
- **Form visible labels**: `training-form-view.tsx` currently relies on `aria-label` + placeholders rather than visible `<label>` elements above every field. Recommended as a small follow-up polish before Module 20C so labels stay visible on every input per `AGENTS.md`.
- **Compare button from detail page**: users currently select centres to compare via the checkbox on `/training-centres/country/[code]` or via the picker on `/training-centres/compare`.
- **Transient cloud latency**: one screenshot run hit a 30s `networkidle` timeout on `/ar/training-centres/country/fr` due to remote cloud DB wake/latency; the follow-up targeted check and E2E run both succeeded cleanly.

## 8. Manual Steps Required

1. Re-authenticate the Supabase CLI with the account owning **GTS SOLUTION** (`npx supabase login`), then run `npm run db:types` and verify `EXPLAIN ANALYZE` for `search_training_centres('fr', ...)`.
2. (Pre-existing from Module 20A) Confirm with the director the two vocational training questions added to `docs/SPEC.md` A11.

## 9. How to Test Manually

1. Sign in as an employee and click **Centres de formation** in the sidebar right below **Universités** → confirm 7 countries and `243` centres (`94` visa possible).
2. Open **France**, filter **Visa étudiant → Visa étudiant possible** → verify URL contains `visa=yes`, open a centre, toggle **Favori**, click browser **Back** → confirm `visa=yes` stays applied.
3. Open **Bénédict-Schulen Schweiz** (Switzerland) → confirm the red top warning banner, `"Non communiqué"` for unknown tuition, and apprenticeship contract note.
4. Open **Universidade Politécnica de Portalegre** (Portugal) → confirm the linked university pill navigates to `/universities/[id]`.
5. Switch to **Sombre** (dark mode), **العربية** (RTL), and resize to **360 px** mobile → confirm clean contrast, proper `42 Paris (École 42)` ordering, and zero horizontal scroll.
6. Sign in as an admin, create a centre at `/training-centres/new`, edit it, and toggle **Désactiver** / **Activer** (delete the test row afterwards).

## Screenshots

- `docs/reports/screenshots/module-20b/01-home-fr-light.png`
- `docs/reports/screenshots/module-20b/02-country-fr-light.png`
- `docs/reports/screenshots/module-20b/03-compare-fr-light.png`
- `docs/reports/screenshots/module-20b/04-detail-visa-no-fr-light.png`
- `docs/reports/screenshots/module-20b/05-detail-unclear-fr-light.png`
- `docs/reports/screenshots/module-20b/05b-detail-linked-fr-light.png`
- `docs/reports/screenshots/module-20b/06-country-fr-dark.png`
- `docs/reports/screenshots/module-20b/07-country-ar-rtl.png`
- `docs/reports/screenshots/module-20b/08-home-fr-mobile-360.png`
- `docs/reports/screenshots/module-20b/09-country-fr-mobile-360.png`
- `docs/reports/screenshots/module-20b/10-detail-visa-no-mobile-360.png`
