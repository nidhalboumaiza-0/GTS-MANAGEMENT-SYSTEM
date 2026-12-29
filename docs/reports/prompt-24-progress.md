# Prompt 24 Progress Tracker — Documents Everywhere, Roles, Deep Tests & Student Space

Started: 2026-12-28 (`HEAD` before Stage 1: `f59bb4e` on top of `ab1b6db`)
Target Development Database: `qefnicuuhtnakbuiujuq` (development only, fake data)

## Skills Loaded & Used
- `ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/SKILL.md` — mandatory for all UI stages)
- `impeccable` (interface polish & anti-pattern audit)
- `postgres-patterns` (`C:\Users\Nidhal\.gemini\config\plugins\ecc\skills\postgres-patterns\SKILL.md` — RLS `(select ...)` InitPlan wrappers, FK indexes, concurrency locking, explicit `GRANT`s)
- `verification-before-completion` (`C:\Users\Nidhal\.gemini\config\skills\verification-before-completion\SKILL.md` — real command verification before every commit/push)

---

## Stage Overview & Status

- [x] **Step 0 — Clean git baseline, spec & skill review, progress file**
  - Verified `git pull` (`Already up to date`), committed & pushed pending verified UI polish (`f59bb4e` on top of `ab1b6db`) per owner's choice, confirmed `git status` clean.
  - Read `AGENTS.md`, `docs/SPEC.md` (rules 7–9, 15, 21, 22), `design-system/MASTER.md`, all feature `README.md` files, and skill `SKILL.md` instructions.
- [x] **Stage 1 — Stop tests from damaging real data, then clean up** *(done)*
- [ ] **Stage 2 — The agency's required documents are always there (`base_requirements` + `effective_requirements` + per-student overrides)** *(in progress)*
- [ ] **Stage 3 — One place where the admin controls every document list (`/config/requirements` 4-tab rebuild + 5 visa/import bug fixes)**
- [ ] **Stage 4 — Make "Candidature" make sense (`Documents du dossier` + `Candidatures universités (n)` + university per-level documents editor)**
- [ ] **Stage 5 — Employees and admin role (explicit promote/demote UI + concurrency-safe last-admin DB lock)**
- [ ] **Stage 6 — Deep AI & employee testing (`getStudentFileTool` fix, 130+ fake-model CI cases, 40-case live run, full employee lifecycle E2E/RLS)**
- [ ] **Stage 7 — Student space: zero-trust security base (threat model, `student_accounts`, `portal_*` RPCs, `/api/portal/files/[id]`, DB login rate limit, exhaustive security suite)**
- [ ] **Stage 8 — Student space: beautiful, mobile-first, multilingual UI (6 student pages, human-confirmation guards, staff preview, settings, FR/EN/AR screenshots & E2E)**
- [ ] **Stage 9 — Final check, empty-DB post-May-2026-defaults migration test, advisors, `EXPLAIN`, walkthrough & owner summary**

---

## Stage Logs

### Stage 1 — Stop tests from damaging real data, then clean up
- Status: Completed & pushed
- Cleanup scripts & safety guards implemented:
  - `scripts/lib/test-account-rules.ts` & `scripts/cleanup-test-accounts.ts`: explicit protected list of the owner admin account + the 5 permanent demo employees (never deletable regardless of role or name, even if promoted to `admin`), deleting only unprotected addresses carrying a 13-digit run ID (`tests/unit/cleanup-test-accounts.test.ts` — 3/3 passed).
  - `scripts/lib/test-leftover-rules.ts` & `scripts/cleanup-test-leftovers.ts`: strict dev project check (`qefnicuuhtnakbuiujuq.supabase.co` only), strict `<prefix>_<13digits>` matching, refusing any `document_type` still in a requirement list, with files, or non-`missing` status, and refusing any `university` with applications, fees, contacts, reports, scholarships, or real-user favourites (`tests/unit/cleanup-test-leftovers.test.ts` — 4/4 passed).
- Real dry-run output before `--apply`:
  - `document_types to delete: 116 (of 149 total; keeping 33 real types)` (`cv_<13d>` and `mod6_temp_<13d>`)
  - `empty missing student_documents lines to delete: 285`
  - `[REFUSED university] "ETH Mod9 1797585546001": has applications (2); has application_fees (1)` (demo student applications/fee attached — preserved safely)
  - `universities to delete: 185 (of 600 total; keeping 415 real catalog entries)`
  - `pdf_form_templates to delete: 1 (E2E Form 1798140730934)` + its `pdf-templates` storage object
- Real dry-run output after `--apply`:
  - `document_types matching strict test pattern: 0`
  - `student_documents pointing to deletable test types: 0`
  - `universities to delete: 0 (of 415 total; keeping 415 real catalog entries)` (only the 1 refused `"ETH Mod9 1797585546001"` remains due to 2 demo applications + 1 fee)
  - `pdf_form_templates matching strict test pattern: 0`
- Test isolation implemented across all RLS & Playwright specs (`tests/helpers/test-prefix.ts`, `tests/rls/rls-catalog-fixture.ts`, `tests/rls/rls-test-helpers.ts`, `tests/rls/rls-teardown.ts`, `tests/rls/zz-verify-zero-leftovers.test.ts`, `tests/e2e/zz-verify-zero-leftovers.spec.ts`, `playwright.config.ts` local mock AI env), removing the Italy -> Romania `copy_requirements` in `tests/rls/config-module6.test.ts` and checking every teardown error.
- Verification commands & real results:
  - `npm run lint`: `0` errors, `0` warnings
  - `npm run typecheck`: `0` errors
  - `npm run test` (unit + AI-eval + RLS Run #1): `92/92` files, `272/272` tests passed (`395.88s`)
  - Consecutive RLS Run #2 (`npx --no-install vitest run tests/rls`): `32/32` files, `60/60` tests passed (`321.62s`)
  - `npm run build`: `111/111` static/dynamic routes built cleanly
  - `npm run test:e2e` + `module-19-part-a-draft.spec.ts` with local fake Anthropic env: `34/34` Playwright tests passed (`workers: 1`)
  - Database invariance snapshots (`BEFORE`, `AFTER RLS #1`, `AFTER RLS #2`, `AFTER E2E`): identical (`document_types: 33`, `requirements: 35`, `student_documents: 160`, `universities: 415`, Romania list `["licence:baccalaureate:false","licence:id_card:false","licence:passport:false","master:baccalaureate:false","master:id_card:false","master:licence_diploma:true","master:passport:false"]`).
- Skipped: None.

---

### Stage 2 — The agency's required documents are always there
- Status: In progress
