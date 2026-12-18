# Module 8C Report — Student Applications & Fees

## 1. Summary
Implemented student university applications, sent documents tracking, agency fee payments with private Storage receipts, student reimbursement payments, per-currency balances, suggested universities, and live University Explorer integration (`fr`, `en`, `ar` with RTL support):
- **Database schema, Storage & RLS (`supabase/migrations/20261218030000_module8c_applications_and_fees.sql`):** Added `applications` (with `UNIQUE NULLS NOT DISTINCT (student_id, university_id, program_id)` and fee consistency constraint), `application_documents`, `application_fees`, and `student_payments`. Applied RLS matching `can_edit_student(student_id)` for mutations and `is_active_staff()` for reads, extended `student-files` Storage policies for `{student_id}/fees/{application_fee_id}/{uuid}.{ext}` via SQL-safe PL/pgSQL path helpers, updated `merge_universities()` to preserve applications, extended `log_activity()`, and added `activity_log` triggers recording before/after values.
- **Applications & Fees (`src/features/applications/`):** Built integer minor-unit currency helpers (`2` decimals for `EUR`/`CHF`/`RON`, `3` decimals for `TND`), cascading filters (`country → level → study_field → university`) with catalog preview (`howToApply`, `languageRequirement`, `requiredDocuments`), prefilled FR/IT platforms (`Campus France / Études en France`, `Universitaly`), prefilled fees & auto-ticked student documents, `"Same as previous application"` shortcut, inline `"Create university"` and `"Create program"` dialogs, 1-step status updates from the list, `"Mark as paid by the agency"` with optional signed receipt upload, `"Record a payment from the student"` prefilled with balance owed, and per-currency totals.
- **Explorer & Student integration:** Enabled `"Start an application"` on `/universities/[id]` (picking an editable student), replaced `"Agency history"` and `"Already used by the agency"` (`used=1`) placeholders with live `applications` queries, added `"Suggested universities"` on the student Applications tab (agency-used first), and extended permanent student deletion in `src/features/students/admin-actions.ts` to remove fee receipt Storage files alongside document files.

## 2. Files Created, Changed, or Deleted & Migrations Added
- **Prerequisite commit already recorded (`d80bea0`, `"fix: study fields split"`):** Split `aerospace_energy_maritime` into `aerospace`, `energy`, and `transport_logistics_maritime` via `supabase/migrations/20261218020000_split_aerospace_energy_maritime_field.sql`, updated `study-field-catalog-part1.ts`, `src/features/universities/README.md`, `tests/unit/universities-mapping.test.ts`, `docs/reports/module-08b.md`, and re-ran `node scripts/import-universities.ts` twice (`updated: 20 -> 0`, `unchanged: 411`).
- **Module 8C migration added:** `supabase/migrations/20261218030000_module8c_applications_and_fees.sql`.
- **Created in `src/features/applications/`:** `README.md`, `index.ts`, `types.ts`, `currency.ts`, `cascade.ts`, `schemas.ts`, `queries-helpers.ts`, `queries-suggested.ts`, `queries.ts`, `actions.ts`, `catalog-actions.ts`, `fee-actions.ts`, and `components/`: `application-status-badge.tsx`, `application-preview-card.tsx`, `inline-university-dialog.tsx`, `inline-program-dialog.tsx`, `new-application-form-helpers.ts`, `use-new-application-form.ts`, `new-application-dialog.tsx`, `fee-and-payment-dialogs.tsx`, `student-finance-summary.tsx`, `application-card-row.tsx`, `student-applications-tab.tsx`, `explorer-integration.tsx`.
- **Created in `src/features/students/`:** `src/features/students/components/student-detail-sections.tsx`.
- **Created tests:** `tests/unit/applications-helpers.test.ts`, `tests/rls/applications-module8c.test.ts`, `tests/e2e/applications-and-fees.spec.ts`.
- **Modified:** `src/lib/supabase/database.types.ts` (regenerated via `npm run db:types`), `src/app/[locale]/(app)/students/[id]/page.tsx`, `src/app/[locale]/(app)/universities/[id]/page.tsx`, `src/features/students/components/student-detail-view.tsx`, `src/features/students/admin-actions.ts`, `src/features/documents/index.ts` (exported `uploadFileToSignedUrl`), `src/features/universities/components/university-detail-view.tsx`, `src/features/universities/components/university-detail-tabs.tsx`, `src/features/universities/queries-explorer.ts`, `src/features/activity/constants.ts`, `src/features/activity/format-values.ts`, `src/features/activity/format-activity.ts`, `src/features/activity/components/activity-history-panel.tsx`, `src/features/activity/components/activity-event-card.tsx`, `messages/fr.json`, `messages/en.json`, `messages/ar.json`.
- **Line-count check:** Zero hand-authored `.ts`/`.tsx` files in `src/` or `tests/` exceed `250` lines (max hand-authored file: `src/features/applications/queries.ts` = `249` lines; generated `src/lib/supabase/database.types.ts` is excluded).

## 3. Commands Run & Observed Results
- `npx supabase db push --remote --yes` & `npm run db:types`: exited `0`; `20261218030000_module8c_applications_and_fees.sql` applied and `src/lib/supabase/database.types.ts` regenerated.
- `npm run lint` (`eslint --max-warnings 0`, after final edit): exited `0` (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`, after final edit): exited `0`.
- `npm run build` (`next build`, after final edit): exited `0` (`69/69` build pages processed).
- `npm run test` (`vitest run`, after final edit): exited `0` (`17` test files, `49` tests passed — including `tests/unit/applications-helpers.test.ts` (3 tests), `tests/rls/applications-module8c.test.ts` (2 tests), and `tests/unit/messages.test.ts` (3 tests)).
- `npm run test:e2e` (`playwright test`, after final edit): exited `0` (`7` specs passed in `58.1s`: `first-login-password`, `config-management`, `staff-audit`, `students-management`, `documents-checklist`, `universities-explorer`, `applications-and-fees`).

## 4. "Done When" Checklist
- **Creating an application for a university already in the catalog takes at most 3 clicks plus the university name:** Done — verified in `tests/e2e/applications-and-fees.spec.ts` (Click 1: "Nouvelle candidature", Click 2: university combobox + type name + Enter, Click 3: "Enregistrer la candidature").
- **Cascading choices only show matching universities:** Done — `filterCascadeUniversities` filters strictly by country, level (including `offersDoctorate`), and study field, verified in `tests/unit/applications-helpers.test.ts`.
- **A new university or program created inline is available for the next student:** Done — verified in `tests/rls/applications-module8c.test.ts` (created by `emp1` and queried by `emp2`) and via `InlineCreateUniversityDialog` / `InlineCreateProgramDialog`.
- **Paid, received, and owed totals per currency are correct:** Done — verified with integer minor units including 3-decimal `TND` and 2-decimal `EUR`/`CHF`/`RON` in `tests/unit/applications-helpers.test.ts` and `tests/e2e/applications-and-fees.spec.ts`.
- **Lint (zero warnings), typecheck, test, build, and test:e2e pass; no file over 300 lines:** Done — all commands exited `0` after the final edit; max hand-authored file length is `249` lines.

## 5. Skills Used
- **`ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/`):** Consulted `SKILL.md` and ran `python .agents/skills/ui-ux-pro-max/scripts/search.py "cascading form wizard inline dialog" --domain ux -n 5` and `python .agents/skills/ui-ux-pro-max/scripts/search.py "financial payment balance table status" --domain ux -n 5` to structure the cascading dialog, inline sub-dialogs, icon+text status badges, responsive application cards, and per-currency balance summary cards using semantic tokens only.
- **`react-patterns`:** Consulted `SKILL.md` to avoid effect-driven state resets by conditionally mounting inner dialog form bodies and keeping hooks/components pure.

## 6. Differences from `docs/SPEC.md` & Decisions Taken
- **Dedicated `src/features/applications/` feature module:** Separated applications and fees into `src/features/applications/` (exposed exclusively through `index.ts` and `queries.ts`) to keep `students` and `universities` cleanly decoupled and well under the 250-line file limit.
- **SQL-safe Storage path policy helper:** Replaced direct folder-index UUID casts on `storage.objects` with `can_read_student_bucket_object()` / `can_write_student_bucket_object()` PL/pgSQL helpers so 3-segment document paths (`{student_id}/{doc_id}/{uuid}.{ext}`) and 4-segment fee receipt paths (`{student_id}/fees/{fee_id}/{uuid}.{ext}`) never collide on PostgreSQL UUID casts.
- **Status update control:** Used an inline `Select` displaying `ApplicationStatusBadge` directly on each application row/card so any of the 5 statuses can be changed immediately from the list without opening an edit form.

## 7. Problems, Known Limits & Open Questions
- None blocking Module 8C. Editing an already-created application's `documentsSent` after creation can be added easily via `updateApplicationDocumentsAction` (already implemented on the server) if needed in a future polish pass; currently documents are ticked at creation (auto-ticked from student files or copied via `"Same as previous application"`).

## 8. Manual Steps Required
- None: migration `20261218030000_module8c_applications_and_fees.sql` is already applied to Supabase project `qefnicuuhtnakbuiujuq`, and `src/lib/supabase/database.types.ts` is up to date.

## 9. How I Can Test It Myself
1. Start `npm run dev` and sign in at `/fr/login` as an employee or admin.
2. Open one of your students (`/fr/students/[id]`) and select the **Candidatures** tab: inspect **Universités suggérées** and click **Nouvelle candidature**.
3. Notice Country, Level, Desired Study Field, Date (today in Tunis), Platform (Campus France for France, Universitaly for Italy), and already-held student documents are prefilled; type a matching university name in the combobox, review the catalog preview, and press **Enregistrer** (or **Enter**).
4. Test **Créer une université** / **Créer un programme** inline, then verify the new entry appears for another student.
5. Change status directly on the application card, click **Marquer payé par l'agence** to confirm the prefilled fee and attach a PDF/JPG/PNG receipt, then click **Enregistrer un paiement de l'étudiant** to verify the prefilled owed balance updates per currency (including 3-decimal `TND`).
6. Open `/fr/universities/[id]` to inspect **Historique agence** and click **Démarrer une candidature**, and test the **Déjà utilisée par l'agence** filter on `/fr/universities/country/[code]`.
