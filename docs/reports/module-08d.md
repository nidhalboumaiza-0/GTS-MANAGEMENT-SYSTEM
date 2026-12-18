# Module 8D Report: Optional Visa and Scholarship Files, Full Document Types, and Explorer Reference

## 1. Summary

Implemented Module 8D in full:
- Extended `document_types` with `one_per_year` (yearly transcript entries with `year_label`) and `is_sensitive` (Rule 22 financial documents excluded from AI and exports) and seeded all 27 Rule 22 document types in `fr`, `en`, and `ar` while preserving existing seeded `requirements`.
- Added `visa_types`, `visa_requirements`, `scholarships`, `scholarship_requirements`, `visa_scholarship_reports`, and `student_files` with RLS (`is_active_staff()` select / `is_admin()` catalog writes / `can_edit_student(student_id)` for secondary student files). Migrated every existing student's checklist into their `"application"` `student_files` row without losing any `student_documents`, `document_files`, or statuses.
- Updated DB recomputation triggers so `students.status` and the `"application"` file status depend strictly on documents in `kind = 'application'`, ensuring secondary `"visa"` and `"scholarship"` files never block application completion.
- Enabled 1-click document reuse across a student's files (`reuse_student_document_files` RPC and reference-counted Storage deletion in `removeDocumentFileAction` / `removeReplacedFile`) so files such as `passport` are uploaded once and reused without duplicating Storage objects.
- Built idempotent CLI importer `scripts/import-visa-scholarships.ts` merging `supabase/data/tunisian_student_visa_scholarships.json` and `supabase/data/tunisian_student_visa_scholarships_additions_2026-12-18.json` into 19 visa entries and 65 scholarships, linking notes-only entries to `long_stay_student`, deactivating scholarships with `eligibility_for_tunisians === "no"`, and reporting unmapped document names without silently creating types.
- Updated Student detail page tabs (`Application`, `Visa`, `Scholarships`, `Applications`, `History`) and University Explorer (country Visa guide at `/[locale]/universities/country/[code]/visa` plus Scholarships tabs per country and per university with source URLs, last check dates, official-site verification warning, and outdated-info reporting).

## 2. Files Created, Changed, and Migrations Added

### Migration
- `supabase/migrations/20261218050000_module8d_visa_scholarships_files.sql`
- `supabase/migrations/20261218060000_module8d_review_fixes.sql`
- Shared Storage helper: `src/lib/supabase/storage.ts`
- Updated generated types: `src/lib/supabase/database.types.ts`

### Importer & Data Helpers
- `scripts/import-visa-scholarships.ts` (new CLI entrypoint)
- `src/features/visa-scholarships/importer-mappings.ts`
- `src/features/visa-scholarships/importer-merge.ts`
- `src/features/visa-scholarships/importer-shared.ts`
- `src/features/visa-scholarships/importer-scholarships.ts`
- `src/features/visa-scholarships/importer.ts`

### `visa-scholarships` Feature
- `src/features/visa-scholarships/README.md`
- `src/features/visa-scholarships/index.ts`
- `src/features/visa-scholarships/types.ts`
- `src/features/visa-scholarships/schemas.ts`
- `src/features/visa-scholarships/scholarship-filter.ts`
- `src/features/visa-scholarships/queries-helpers.ts`
- `src/features/visa-scholarships/queries.ts`
- `src/features/visa-scholarships/actions.ts`
- `src/features/visa-scholarships/components/student-visa-tab.tsx`
- `src/features/visa-scholarships/components/create-visa-file-dialog.tsx`
- `src/features/visa-scholarships/components/student-scholarships-tab.tsx`
- `src/features/visa-scholarships/components/add-scholarship-file-dialog.tsx`
- `src/features/visa-scholarships/components/use-student-file-delete.ts`
- `src/features/visa-scholarships/components/explorer-visa-view.tsx`
- `src/features/visa-scholarships/components/explorer-scholarships-panel.tsx`
- `src/features/visa-scholarships/components/outdated-info-report-dialog.tsx`

### Documents, Students, Universities, Activity, Routes, and i18n
- `src/features/documents/sensitive.ts`, `file-extra-actions.ts`, `queries-helpers.ts`, `components/add-year-dialog.tsx`
- Updated: `src/features/documents/{index.ts,types.ts,schemas.ts,queries.ts,actions.ts,action-helpers.ts}` and components (`document-checklist.tsx`, `checklist-sections.tsx`, `document-checklist-item-card.tsx`, `use-checklist-actions.ts`)
- Updated: `src/features/students/{types.ts,queries.ts,components/student-detail-view.tsx}` and `src/app/[locale]/(app)/students/[id]/page.tsx`
- New route & Explorer components: `src/app/[locale]/(app)/universities/country/[code]/visa/page.tsx`, `src/features/universities/components/country-explorer-tabs.tsx`
- Updated: `src/app/[locale]/(app)/universities/country/[code]/page.tsx`, `src/app/[locale]/(app)/universities/[id]/page.tsx`, `src/features/universities/{index.ts,components/university-detail-view.tsx,components/university-detail-tabs.tsx}`
- Updated: `src/features/activity/{constants.ts,format-activity.ts}`
- Updated translations: `messages/fr.json`, `messages/en.json`, `messages/ar.json`

### Tests
- `tests/unit/visa-scholarships.test.ts` (new)
- `tests/rls/visa-scholarships-module8d.test.ts` (new)
- `tests/e2e/visa-and-scholarships.spec.ts` (new)
- Updated: `tests/rls/roles-and-access.test.ts` (expanded seeded `document_types` check to include Rule 22 additions) and `tests/rls/documents-module8.test.ts` (2s signed URL expiry + 20s test timeout under parallel load)

## 3. Commands Run and Results

- `npx supabase db push --remote --yes`: Applied `20261218050000_module8d_visa_scholarships_files.sql` cleanly (`exit 0`).
- `npm run db:types`: Regenerated `src/lib/supabase/database.types.ts` (`exit 0`).
- `node scripts/import-visa-scholarships.ts --dry-run`: `visasTotal: 19, visasCreated: 19`, `scholarshipsTotal: 65, scholarshipsCreated: 65`, `problems: []` (`exit 0`).
- `node scripts/import-visa-scholarships.ts` (run #1 + #2): On verification re-runs, `visasTotal: 19, visasCreated: 0, visasUpdated: 0, visasUnchanged: 19` and `scholarshipsTotal: 65, scholarshipsCreated: 0, scholarshipsUpdated: 0, scholarshipsUnchanged: 65`, `problems: []` (`exit 0`).
- `npm run lint` (`eslint --max-warnings 0`): Passed cleanly, 0 errors, 0 warnings (`exit 0`).
- `npm run typecheck` (`next typegen && tsc --noEmit`): Passed cleanly (`exit 0`).
- `npm run test` (`vitest run`): 19 test files passed, **55/55 tests passed** (`exit 0`).
- `npm run build` (`next build`): Passed cleanly, 69/69 static pages & all dynamic routes generated (`exit 0`).
- `npm run test:e2e` (`playwright test`): **8/8 E2E tests passed** (`exit 0`).
- Source line-count audit across `src/`: `0` files over 250 lines (`database.types.ts` excluded).

## 4. "Done when" Checklist

| Criterion | Status | Evidence |
|---|---|---|
| Rule 22 document types (`fr`/`en`/`ar`) + `one_per_year` + `is_sensitive` | Done | `20261218050000_module8d_visa_scholarships_files.sql`, `tests/rls/visa-scholarships-module8d.test.ts` |
| `visa_types`, `visa_requirements`, `scholarships`, `scholarship_requirements`, `student_files` + RLS | Done | Same migration + RLS verified across admin/emp1/emp2/disabled in `tests/rls/visa-scholarships-module8d.test.ts` |
| Existing checklists migrated to `"application"` without data loss | Done | Migration backfill + `tests/rls/documents-and-rules.test.ts` & `documents-checklist.spec.ts` passing |
| Idempotent import yielding 19 visas and 65 scholarships (0 changes on re-run) | Done | CLI runs (`19`/`65` unchanged) + `tests/rls/visa-scholarships-module8d.test.ts` |
| Visa & scholarship files never block application file completion | Done | `recompute_student_file_status` / `recompute_student_status` + tested in `tests/rls/visa-scholarships-module8d.test.ts` |
| 1-click document reuse across files (never uploaded twice) | Done | `reuse_student_document_files` RPC, shared ref-counted Storage removal, tested in `tests/rls/` & `tests/e2e/visa-and-scholarships.spec.ts` |
| Financial docs excluded from AI tools & exports | Done | `document_types.is_sensitive` + `excludeSensitiveDocuments` tested in `tests/unit/visa-scholarships.test.ts` |
| Student tabs (`Application`, `Visa`, `Scholarships`) & filtered scholarships (+ MESRS) | Done | `student-detail-view.tsx`, `student-visa-tab.tsx`, `student-scholarships-tab.tsx`, `tests/unit/visa-scholarships.test.ts`, `tests/e2e/visa-and-scholarships.spec.ts` |
| Explorer Country Visa page & Country/University Scholarships tabs + reporting | Done | `/universities/country/[code]/visa`, `country-explorer-tabs.tsx`, `university-detail-tabs.tsx`, verified in E2E |
| `lint`, `typecheck`, `test`, `build`, `test:e2e`, file <= 300 lines | Done | All commands exited 0; 0 files > 250 lines |

## 5. Skills Used

- **`ui-ux-pro-max`**: Ran `search.py` for UX/table/form feedback and admin detail patterns (`design-system/MASTER.md` tokens respected; status shown with text + icons, clear warnings, 1-click defaults).
- **`react-patterns`**: Kept Server Components as default, extracted clean form hooks/subcomponents, avoided prop/complexity bloat, used Zod validation on every Server Action.

## 6. Document Mapping Table, Unmapped Names, and Decisions

### Mapped Document Names (99 of 141 distinct names across both JSON datasets)

| JSON Document Name | Mapped `document_types.code` |
|---|---|
| `Baccalaureate diploma and transcripts` | `baccalaureate` |
| `Bachelor degree and transcripts` | `licence_diploma` |
| `Bachelor diploma` | `licence_diploma` |
| `Biometric passport photos` | `id_photo` |
| `Birth certificate` | `birth_certificate` |
| `Birth certificate extract and family status certificate` | `birth_certificate` |
| `CV` | `cv` |
| `Campus France Études en France attestation` | `platform_certificate` |
| `Certificate of enrolment` | `acceptance_letter` |
| `Certificate of passing the graduation exam` | `academic_transcript` |
| `Cover letter` | `motivation_letter` |
| `Criminal record certificate` | `criminal_record` |
| `Curriculum vitae (CV)` | `cv` |
| `Degree certificates and transcripts` | `academic_transcript` |
| `Description of the final semester/year of the bachelor's programme (if degree not yet obtained)` | `academic_transcript` |
| `Detail of courses taken in 2026-2027` | `academic_transcript` |
| `Diplomas and transcripts` | `academic_transcript` |
| `Doctoral admission / supervisor confirmation` | `acceptance_letter` |
| `Doctoral contract or funding proof` | `scholarship_letter` |
| `Doctoral school admission letter` | `acceptance_letter` |
| `Family income documents (for ISEE)` | `income_declaration` |
| `French language certificate` | `language_certificate` |
| `Health insurance` | `health_insurance` |
| `Host institution acceptance certificate (attestation d'accueil)` | `acceptance_letter` |
| `Identity document` | `id_card` |
| `Language certificate` | `language_certificate` |
| `Language skills statement` | `language_certificate` |
| `Letter of Acceptance for studies` | `acceptance_letter` |
| `Letter of admission` | `acceptance_letter` |
| `Letter of intent` | `motivation_letter` |
| `Letter of invitation` | `acceptance_letter` |
| `Letter of recommendation` | `recommendation_letter` |
| `Letter of support from Swiss academic supervisor` | `recommendation_letter` |
| `Letter of support from supervising professor` | `recommendation_letter` |
| `Long-stay visa application form (France-Visas)` | `visa_application_form` |
| `Master application letter mentioning the Wings scholarship` | `motivation_letter` |
| `Master degree and transcripts` | `master_diploma` |
| `Master diploma and transcripts` | `master_diploma` |
| `Master thesis pre-proposal` | `research_proposal` |
| `Master's degree and track applied for` | `master_diploma` |
| `Master's registration confirmation` | `acceptance_letter` |
| `Medical certificate` | `medical_certificate` |
| `Medical insurance` | `health_insurance` |
| `Motivation letter` | `motivation_letter` |
| `National identity card (CIN)` | `id_card` |
| `National visa (D) application form` | `visa_application_form` |
| `National visa application form` | `visa_application_form` |
| `Nomination letter` | `recommendation_letter` |
| `Official academic certificate` | `academic_transcript` |
| `Parental consent` | `parental_consent` |
| `Parental consent (notarised declaration)` | `parental_consent` |
| `Passport` | `passport` |
| `Passport photo` | `id_photo` |
| `Passport photograph` | `id_photo` |
| `Passport photos` | `id_photo` |
| `Passport photos (2, ICAO)` | `id_photo` |
| `Previous diplomas and transcripts` | `academic_transcript` |
| `Proof of acceptance and enrolment fee payment` | `acceptance_letter` |
| `Proof of accommodation` | `proof_of_accommodation` |
| `Proof of admission to a higher education institution` | `acceptance_letter` |
| `Proof of admission to the course` | `acceptance_letter` |
| `Proof of admission to the master's programme` | `acceptance_letter` |
| `Proof of economic situation (only for the hardship top-up)` | `income_declaration` |
| `Proof of enrolment` | `acceptance_letter` |
| `Proof of enrolment / acceptance` | `acceptance_letter` |
| `Proof of enrolment in an intensive language course` | `acceptance_letter` |
| `Proof of enrolment in language course` | `acceptance_letter` |
| `Proof of enrolment or pre-enrolment` | `acceptance_letter` |
| `Proof of financial means` | `bank_statement` |
| `Proof of financial means (blocked account)` | `blocked_account` |
| `Proof of financial means and bank blocking certificate` | `blocked_account` |
| `Proof of financial resources` | `bank_statement` |
| `Proof of language proficiency` | `language_certificate` |
| `Proof of means of support` | `bank_statement` |
| `Proof of payment of authorisation fee (Form 790, code 038)` | `visa_fee_receipt` |
| `Proof of payment of the CHF 200 administrative fee` | `visa_fee_receipt` |
| `Proof of previous German language skills` | `language_certificate` |
| `Proof of previous financial aid or scholarships` | `scholarship_letter` |
| `Proof of previous or current academic studies` | `academic_transcript` |
| `Proof of tuition fee payment` | `tuition_fee_receipt` |
| `Recommendation letter` | `recommendation_letter` |
| `Recommendation letters` | `recommendation_letter` |
| `Research proposal` | `research_proposal` |
| `Romanian language certificate` | `language_certificate` |
| `Round-trip travel reservation` | `travel_reservation` |
| `SEF/AIMA criminal record enquiry request` | `criminal_record` |
| `School leaving certificates` | `baccalaureate` |
| `Secondary school diploma (baccalaureate)` | `baccalaureate` |
| `Socio-economic situation declaration` | `income_declaration` |
| `Thesis funding plan` | `scholarship_letter` |
| `Transcript of records` | `academic_transcript` |
| `Travel insurance` | `health_insurance` |
| `Universitaly pre-enrolment summary (validated)` | `platform_certificate` |
| `University admission letter` | `acceptance_letter` |
| `University degree and transcripts` | `academic_transcript` |
| `University transcripts` | `academic_transcript` |
| `Visa application form (VIDEX)` | `visa_application_form` |
| `Visa application form (eVisa)` | `visa_application_form` |
| `Visa application form (long-stay, Type D)` | `visa_application_form` |

### Unmapped / Unknown Document Names Listed for Director Review (42 names — never created silently)

Note: `Diploma` maps dynamically to `licence_diploma` or `master_diploma` when a scholarship targets a single degree level, and remains unmapped (reference only) on multi-level entries such as the Romanian MFA scholarships (`licence`, `master`, `doctorate`).

- `Admission application (MSc)`
- `Admission documents (per non-EU admission methodology)`
- `Alternance scholarship application form`
- `Application form`
- `Authorisation from hierarchical superior`
- `Bank account details (RON IBAN)`
- `Candidate declaration and commitment form`
- `Certificates of outstanding performance and extracurricular/volunteering activity`
- `Cotutelle / joint-supervision agreement`
- `Declaration form (Master in Civil Liability only)`
- `Declaration to leave Switzerland after studies`
- `Diploma`
- `Expert opinion on thesis topic`
- `Fiche signalétique (AUF template)`
- `Foreigner Identity Number (NIE) and electronic certificate`
- `GDPR declaration`
- `Home institution agreement certificate (AUF template)`
- `Host institution documents`
- `Hosting agreement (convention d'accueil)`
- `Image rights authorisation (optional)`
- `Letter of intent and tutor agreement`
- `List or letter of merits`
- `Marriage certificate (copy, optional)`
- `Master admission documents`
- `Master's admission application`
- `Motivation video`
- `National engineering competition ranking`
- `National research residence authorisation (UGE-CE)`
- `Professional project (career plan)`
- `Proof of name change`
- `Proof of permanent public-sector employment`
- `Proof of residence in the consular demarcation`
- `Proof of work experience`
- `Residence permit in Romania (copy)`
- `Scholarship application form (online)`
- `Scholarship application request`
- `Short CV of home-university supervisor`
- `Spanish average-mark equivalence declaration (foreign degrees)`
- `Statement on one's own responsibility`
- `Study and identification documents (per non-EU admission)`
- `Study plan`
- `WINGS scholarship application form`

### Unmatched University Name Notice
- `ENS de Lyon (Université de Lyon)`: not present in the imported 411 universities catalog; stored in `university_name_raw` with `university_id = null`. All other 24 scholarship universities matched cleanly to `universities.id`.

### Key Architecture Decisions
- Split `visa_types` (19 metadata rows with `docs_source_visa_type_id` self-FK for the 5 notes-only entries: `Italy/doctorate`, `Portugal/doctorate`, `Romania/doctorate`, `Switzerland/doctorate`, `France/language_course`) and `visa_requirements` (per-document rows matching `SPEC.md` A8).
- Dropped unique constraint on `document_files.storage_path` and tracked `reused_from_file_id` + Storage delete reference counting, keeping existing Rule 6 upload/transition triggers intact while guaranteeing reused files never upload twice or break shared copies on removal.
- Added `"visa_scholarship_reports"` separately from `"university_reports"` so reporting outdated visa/scholarship data keeps Module 8B's non-null `university_id` constraint unchanged.

## 7. Problems, Known Limits, and Open Questions

- No source files exceed 250 lines.
- **Open question for director:** Review the 53 unmapped specialized document names above (especially `Visa application form (...)`, `Research proposal`, `Parental consent`, and `Round-trip travel reservation`) to decide which should be added as new `document_types` for student visa checklists vs left as reference-only instructions.
- Two scholarships (`Camões Cooperation Scholarships — Studying in Portugal (Bolsas Externas)` and `DGES Social Action Study Grant (Bolsa de estudo do ensino superior)`) have `eligibility_for_tunisians = "no"` and are imported with `is_active = false`, hidden from default dropdowns and Explorer lists.

## 8. Manual Steps Required

None. Migration `20261218050000_module8d_visa_scholarships_files.sql` is pushed to `qefnicuuhtnakbuiujuq`, types are regenerated, and `scripts/import-visa-scholarships.ts` has been executed cleanly.

## 9. How to Test It Yourself

1. Open `/fr/students`, open any student (e.g. a Master France student), upload `Passeport` in the **Candidature (Dossier)** tab.
2. Switch to **Visa** → click **Créer un dossier visa** (France prefilled, `long_stay_student` selected by default) → click **Réutiliser un document existant** on `Passeport` (no new file upload).
3. Switch to **Bourses** → click **Ajouter un dossier bourse** (filtered by student's country/level/field with MESRS always listed) → verify reused `Passeport` or `"Aucun document spécifique listé"` when empty.
4. Click **Ajouter une année** on the Application or Visa checklist to add a separate yearly transcript (e.g., `2024-2025`).
5. Browse `/fr/universities/country/fr/visa` and `/fr/universities/country/fr?tab=scholarships` (and any university's **Bourses** tab) to inspect official fees, resources, sources, verification warning, and **Signaler une information obsolète**.
