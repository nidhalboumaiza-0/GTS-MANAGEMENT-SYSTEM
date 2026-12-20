# Module 15B Report — Catalog Kept Up to Date from Emails (& Module 15 Hardening)

## 1. Summary

Completed Section 0 hardening for Module 15 (`acceptEmailToCheckAction` / `dismissEmailToCheckAction` student application ownership verification and atomic conditional `review_status = 'to_check'` claim preventing double Accept/Dismiss), and implemented Module 15B so the same AI email classification pass extracts university contacts, email domains, fees, deadlines, required documents, application URLs, programs, scholarship updates, and visa rules.

New organizational contacts and sender email domains are added automatically (audited in `email_ai_changes` and `activity_log` with `by_ai: true` and full Undo support via `undo_email_ai_change`), while catalog value changes (fees, URLs, documents, deadlines, programs, scholarships, visa rules) are queued and deduplicated in `catalog_suggestions` (`pending` or `conflict`) for admin review at `/catalog/updates`.

## 2. Files Created, Changed, Deleted & Migrations Added

### Migrations
- `supabase/migrations/20261218220000_module15b_catalog_updates.sql` — creates `university_contacts` (migrating existing `universities.contact_email` and `phone` and commenting them as `@deprecated`) and `catalog_suggestions` (unique dedupe index `(entity_type, entity_id, field, new_value_hash)`), adds RLS + `protect_university_contacts_ai_flag()`, seeds `app_settings.catalog_website_check_enabled = false`, extends `email_ai_changes` + `undo_email_ai_change` for `university_contacts` / `universities`, and extends `log_activity`.

### Created Files
- `src/features/emails/ai/catalog-university-match.ts` — strict university matcher (`extractDomain`, `isOrganizationalDomain`, `resolveMatchedUniversity`).
- `src/features/emails/ai/catalog-contacts-sync.ts` — auto-creates/bumps `university_contacts`, adds new `universities.email_domains`, bumps `last_checked_at`, and records `email_ai_changes` + `activity_log`.
- `src/features/emails/ai/catalog-suggestions-upsert.ts` — deduplicates `catalog_suggestions`, skips `accepted`/`refused`, increments `times_seen` + appends `source_email_ids`.
- `src/features/emails/ai/catalog-suggestions-emit.ts` — emits university, program, visa rule, and scholarship suggestions (skipping student-specific amounts).
- `src/features/emails/ai/catalog-updates.ts` — orchestrates catalog updates inside the existing classification pipeline.
- `src/features/universities/catalog-types.ts` — TypeScript interfaces for contacts and catalog suggestions.
- `src/features/universities/contacts-queries.ts` — `"server-only"` queries including exported `getUniversityContacts(universityId)` and `getUniversityContactsForDetail(locale, universityId)`.
- `src/features/universities/contacts-actions.ts` — admin Server Actions for adding/editing/deactivating university contacts (`saveUniversityContactAction`, `setUniversityContactActiveAction`).
- `src/features/universities/suggestions-queries.ts` — sidebar count badge, per-entity badge counts, and paginated `/catalog/updates` query.
- `src/features/universities/suggestions-apply.ts` — admin catalog update applicator across university, program, scholarship, and visa rule fields.
- `src/features/universities/suggestions-actions.ts` — admin `acceptCatalogSuggestionAction` and `refuseCatalogSuggestionAction` with atomic claim and `log_activity`.
- `src/features/universities/components/university-contacts-card.tsx` & `university-contact-dialog.tsx` — university page Contacts section (AI badge, Copy email/phone, Undo, admin Add/Edit/Deactivate).
- `src/features/universities/components/catalog-updates-view.tsx` & `src/app/[locale]/(app)/catalog/updates/page.tsx` — `/catalog/updates` review queue (admin Accept/Refuse, employee read-only).
- `tests/unit/module15-hardening.test.ts` — unit test for Section 0 application ownership & double Accept/Dismiss idempotency.
- `tests/unit/catalog-ai-module15b.test.ts` — mock-model unit tests for AI contact/domain extraction, fee suggestions, conflicts, repeats (`times_seen = 2`), refused skipping, and personal discount filtering.
- `tests/rls/catalog-updates-module15b.test.ts` — live Supabase RLS + Undo + repeat suggestion + atomic accept tests.
- `tests/e2e/catalog-updates-module15b.spec.ts` — sequential Playwright E2E test (AI contact + Undo on university page, admin Accept fee on `/catalog/updates`, program fee visible in UI, employee read-only & Arabic RTL check).

### Changed Files
- `src/features/emails/ai/actions.ts`, `classifier.ts`, `classify-helpers.ts`, `classify-job.ts`, `schemas.ts`, `src/features/emails/types.ts`
- `src/features/universities/types.ts`, `queries.ts`, `index.ts`, `components/university-detail-view.tsx`, `components/university-detail-tabs.tsx`, `components/country-explorer-tabs.tsx`
- `src/features/visa-scholarships/components/explorer-scholarships-panel.tsx`, `components/explorer-visa-view.tsx`
- `src/app/[locale]/(app)/universities/[id]/page.tsx`, `universities/country/[code]/page.tsx`, `universities/country/[code]/visa/page.tsx`, `layout.tsx`
- `src/components/layout/sidebar-nav-list.tsx`
- `src/features/config/types.ts`, `queries.ts`, `schemas.ts`, `matrix-actions.ts`, `components/settings-config-view.tsx`
- `src/features/activity/constants.ts`, `format-activity.ts`
- `src/features/students/components/command-palette.tsx` (added `try/catch` around async search action so transient errors cannot leave loading stuck)
- `src/lib/supabase/database.types.ts`
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`
- `playwright.config.ts`, `tests/e2e/documents-checklist.spec.ts`, `tests/rls/email-ai-notifications-module15.test.ts`

### Deleted Files
- None.

## 3. Verification Commands Run

All checks were executed after the final edit:

- `npx supabase db push --remote --yes; npm run db:types` — exited `0` (migration `20261218220000_module15b_catalog_updates.sql` pushed and types regenerated).
- `npm run lint` (`eslint --max-warnings 0`) — passed (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`) — passed (`0` errors).
- `npm run test` (`vitest run`) — passed: `48/48` test files, `130/130` tests (unit + live Supabase RLS tests).
- `npm run build` (`next build`) — passed cleanly (`/[locale]/catalog/updates` built).
- `npm run test:e2e` (`playwright test`, sequential `workers: 1`) — passed: `17/17` specs passed (`8.3m`).
- `npx tsx scripts/cleanup-test-accounts.ts` — confirmed `5` permanent renamed demo employee accounts and `0` temporary E2E accounts left behind.

## 4. Requirements & "Done When" Checklist

- **Section 0 Hardening**:
  - `acceptEmailToCheckAction` verifies all target `applicationId`s belong to `emailRow.student_id` (`invalidInput` on mismatch) — verified in `tests/unit/module15-hardening.test.ts`.
  - Conditional update `review_status = 'to_check'` prevents double Accept and Dismiss after Accept (`alreadyHandled`) — verified in `tests/unit/module15-hardening.test.ts`.
- **Database & RLS**:
  - `university_contacts` & `catalog_suggestions` tables created, `universities.contact_email`/`phone` migrated & deprecated in SQL comments, `catalog_website_check_enabled = false` seeded — verified in `20261218220000_module15b_catalog_updates.sql`.
  - Non-admin cannot insert `created_by_ai = true` contacts or accept/refuse suggestions via RLS — verified in `tests/rls/catalog-updates-module15b.test.ts`.
- **Single-Call Extraction & Strict Matching**:
  - Extended `emailClassificationSchema` & `EMAIL_CLASSIFIER_SYSTEM_PROMPT` (`catalog` object + student-specific fee exclusion) — verified in `tests/unit/catalog-ai-module15b.test.ts`.
- **Automatic Contacts & Undo**:
  - Admissions email creates AI contact + adds domain + records `email_ai_changes` / `activity_log`; `undo_email_ai_change` deletes contact & removes domain — verified in `tests/rls/catalog-updates-module15b.test.ts` and `tests/e2e/catalog-updates-module15b.spec.ts`.
- **Suggestions Queue (`/catalog/updates`), Badges & Accept/Refuse**:
  - Fees create `pending`/`conflict` suggestions, repeats increment `times_seen`, refused stays blocked, student discounts are ignored — verified in `tests/unit/catalog-ai-module15b.test.ts` & `tests/rls/catalog-updates-module15b.test.ts`.
  - Badges appear on sidebar, University header, Scholarships, and Visa guide pages; admin Accept updates `university_programs` fee and logs `catalog_suggestion_accepted`; employees see read-only view — verified in `tests/e2e/catalog-updates-module15b.spec.ts`.
- **University Page & Config Setting**:
  - Contacts section displays office, person, role, email/phone with Copy buttons, AI badge, Undo, source email link, and admin CRUD; `getUniversityContacts(universityId)` exported from `src/features/universities/queries.ts` & `contacts-queries.ts`.
  - `catalog_website_check_enabled` toggle added in `/config/settings` (`SettingsConfigView`).

## 5. Skills Used

- `ui-ux-pro-max`: queried `python .agents/skills/ui-ux-pro-max/scripts/search.py "contacts list diff suggestion review badge" --domain ux` before designing the Contacts card and `/catalog/updates` diff cards/badges (applied contextual badges without competing live regions, single-line pill truncation safety, semantic tokens, light/dark parity, and RTL logical spacing).

## 6. Differences from SPEC & Design Decisions

- Added scholarship suggestion support (`deadline_text`, `url`, `required_documents`) matched via the university or the student's `scholarship` `student_files` row when the summary/office indicates a scholarship email.
- Displayed program fees via a small `ProgramFeeBadge` inside `UniversityDetailTabs` (`ProgramsPanel`) so accepted `program.fee` updates are immediately visible on the university detail page.
- Raised sequential Playwright timeouts slightly in `playwright.config.ts` (`timeout: 120_000`, `expect: 25_000`, `actionTimeout: 20_000`) and `tests/e2e/documents-checklist.spec.ts` (`20_000`) so remote Supabase cloud Storage/Auth latency spikes do not time out mid-batch, plus added `try/catch` error recovery to `useCommandSearchQuery` in `command-palette.tsx`.

## 7. Problems, Known Limits & Open Questions

- `catalog_website_check_enabled` is stored and editable in `/config/settings` (default `false`) as requested; automated website crawling is deferred to a later module.
- Live Anthropic classification was not executed in tests; all AI extraction tests use `MockLanguageModelV4` (`createFakeLanguageModel`).

## 8. Manual Steps Required

- None beyond existing Module 14/15 environment variables (`ANTHROPIC_API_KEY`, `INBOX_EMAIL`, `INBOX_APP_PASSWORD`, `CRON_SECRET`) when testing with a live inbox or live Claude API.

## 9. How to Test It Yourself

1. Sign in as admin, open `/fr/universities/<id>` to view, add, edit, copy, or undo entries in the **Contacts** section.
2. Open `/fr/catalog/updates` (linked from the sidebar under Universities or via any pending update badge) to filter `À vérifier` / `Conflits` / `Acceptées` / `Refusées`, inspect source emails, and click **Accepter** or **Refuser**.
3. Sign in as an employee and open `/fr/catalog/updates` (or `/ar/catalog/updates`) to confirm read-only visibility without Accept/Refuse actions.
4. Open `/fr/config/settings` as admin to inspect and toggle `Vérification automatique des sites catalogue`.

## Review fixes — Safe Automatic Contacts & Domains

- **Domain allow-list & strict guards** (`src/features/emails/ai/catalog-university-match.ts`):
  - Auto-adding to `universities.email_domains` now runs ONLY for the real email sender's domain (never domains mentioned inside the email body), and ONLY when all checks pass:
    - sender is not the student (`students.email` / `students.application_email`), not a known staff/agency auth email (`admin.auth.admin.listUsers` cached per client), and not `INBOX_EMAIL` / its domain (`loadBlockedSenderContext`),
    - `classification.confidence >= AI_AUTO_APPLY_THRESHOLD` (`0.85`),
    - domain is not free/ISP mail (`FREE_EMAIL_DOMAINS` extended with `gmx.de`, `gmx.net`, `web.de`, `libero.it`, `orange.fr`, `laposte.net`, `free.fr`, `wanadoo.fr`, `yandex.com`, `mail.ru`, `aol.com`, `topnet.tn`, `planet.tn`, `gnet.tn`, plus `yahoo.*` / `hotmail.*` / `outlook.*` / `live.*` country variants) and not any `*.tn` domain (`isTunisianDomain`),
    - domain is not already owned by another university (`isDomainOwnedByOtherUniversity`).
  - Matching now resolves the student's unique/default application university before falling back to sender domain matching so a shared domain owned by another university still routes to the student's university as a conflict suggestion.
- **Contact auto-creation vs. suggestions** (`src/features/emails/ai/catalog-contacts-sync.ts`, `src/features/emails/ai/catalog-body-contacts.ts`):
  - Only the real sender creates a `university_contacts` row automatically under the exact same conditions above; non-student/non-`.tn` organizational senders below `0.85` confidence or whose domain belongs to another university emit `catalog_suggestions` (`email_domains` and `contact`) instead.
  - Contact emails and phones found in the email body become `catalog_suggestions` (`field: "contact"` and `field: "email_domains"`), unless the email's domain is already in that university's `email_domains` (at `>= 0.85` confidence).
- **Accept support & formatting** (`src/features/universities/suggestions-apply.ts`, `src/features/universities/suggestions-actions.ts`, `src/features/universities/components/catalog-updates-view.tsx`, `messages/{fr,en,ar}.json`):
  - Accepting an `email_domains` or `contact` suggestion in `/catalog/updates` updates `universities.email_domains` or inserts/updates `university_contacts` through the audited admin flow.
- **E2E timeout adjustments**:
  - Updated `tests/e2e/first-login-password.spec.ts` to target the visible row inside `Historique` tabpanel and set `test.setTimeout(180_000)` on `tests/e2e/documents-checklist.spec.ts` (6 remote Storage uploads) plus `test.setTimeout`/`expect` 30s on `visa-and-scholarships.spec.ts`.
- **Re-verification after final edit**:
  - `npm run lint`: passed (`0` errors, `0` warnings).
  - `npm run typecheck`: passed.
  - `npm run test` (`vitest run`): passed (`49/49` files, `135/135` tests, including 5 new tests in `tests/unit/catalog-contacts-safety.test.ts` plus existing `catalog-ai-module15b.test.ts` and `catalog-updates-module15b.test.ts`).
  - `npm run build`: passed cleanly.
  - `npm run test:e2e` (`workers: 1`): passed (`17/17` specs in `6.5m`).
  - `npx tsx scripts/cleanup-test-accounts.ts`: confirmed `5` kept permanent demo employee accounts and zero stray test accounts.

### Step 0 Final Fix — Never Auto-Add New Domains & `ANTHROPIC_BASE_URL`
- **No automatic new domains** (`src/features/emails/ai/catalog-contacts-sync.ts`, `catalog-body-contacts.ts`, `catalog-suggestions-upsert.ts`):
  - `syncRealSender` no longer calls `email_domains` updates automatically; if a sender's domain is not already in `univ.emailDomains`, it creates `email_domains` and `contact` suggestions only (admin Accept adds them).
  - Auto-creating/bumping a `university_contacts` row now happens only when the sender's domain is already in `univ.emailDomains` AND all safety guards pass (not blocked, `confidence >= AI_AUTO_APPLY_THRESHOLD`, not owned by another university).
  - Added per-email deduplication guard in `upsertCatalogSuggestion` (`source_email_ids.includes(input.emailId)`) so a single email cannot increment `times_seen` twice.
  - Kept the `ANTHROPIC_BASE_URL` support in `src/lib/ai/env.ts` and `src/lib/ai/client.ts` (for OpenRouter/gateway testing) and added `tests/unit/ai-base-url.test.ts`.
- **Tests updated**:
  - `tests/unit/catalog-contacts-safety.test.ts` (7 tests, including `campusfrance.org` -> suggestions only, known domain -> contact auto-added, and admin Accept of domain -> next email auto-adds contact), `tests/unit/catalog-ai-module15b.test.ts`, `tests/rls/catalog-updates-module15b.test.ts`, `tests/unit/ai-base-url.test.ts`.
  - Stabilized E2E locators/timeouts in `tests/e2e/ai-usage-and-budget.spec.ts`, `tests/e2e/catalog-updates-module15b.spec.ts`, `tests/e2e/documents-checklist.spec.ts`, and `tests/e2e/staff-audit.spec.ts`.
- **Verification**:
  - `npm run lint`: passed (`0` errors, `0` warnings).
  - `npm run typecheck`: passed.
  - `npm run test`: `49/50` passed on first pass (`137/137`), then fixed `vi.hoisted()` in `tests/unit/ai-base-url.test.ts` and re-ran (`1/1` passed; `50/50` files, `138/138` tests total).
  - `npm run build`: passed cleanly.
  - `npm run test:e2e`: `16/17` passed in `6.4m`; `module-10b.spec.ts` hit an intermittent Postgres `canceling statement due to statement timeout` in `search_students` and passed on re-run (`1/1` in `28.0s`).
