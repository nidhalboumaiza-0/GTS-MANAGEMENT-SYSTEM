# Module 15D Report — Sender-Aware Attachment Reading & Visible Skipped Attachments

## 1. Summary
Module 15D implements the owner's 2026-12-20 decision for email attachment reading and makes skipped attachments visible to staff:
- **Docs updated**: Recorded the exact rule and date in `docs/SPEC.md` (rule 22) and `README.md` (`Security`).
- **Sender classification (`organisation` vs `personal`)**: Added `src/features/emails/ai/sender-class.ts` to classify senders as `"organisation"` (known orgs such as `campusfrance.org`, `vfsglobal.com`, `tlscontact.com`, `daad.de`, university domains, or any non-personal/non-free/non-`*.tn` domain) vs `"personal"` (student emails, staff/INBOX domain, free/ISP providers, `*.tn`, or unknown/empty).
- **Rules by sender class** (`src/features/emails/ai/attachment-reader.ts`):
  - `organisation`: reads every PDF/PNG/JPEG (max 3, max 5 MB each) regardless of filename (`scan001.pdf`, `facture_2027.pdf`, `IMG_1234.jpg` allowed). Still blocks bank statements (`releve bancaire`, `bank statement`, `statement`), `rib`, `iban`, `passport`/`passeport`, `cin`, `carte identite`, `id card`, `identity`, `salary`/`salaire`/`fiche de paie`/`payslip`.
  - `personal`: strict blocklist (IDs, bank docs, AND invoices/receipts/payments) plus decision-letter allowlist (default deny).
  - Keeps `"only when it matters"` (stripped body < 400 chars or attachment mention) and never reads restricted emails.
- **Financial safety & IBAN masking**: Payment requests still only create `student_tasks` (never mark fees paid or modify student financial rows). Added `maskIban()` and `maskIbansInText()` (last 4 characters only) applied to notifications (`emitOutcomeNotifications`) and the daily digest (`digest-queries.ts`).
- **Visible skipped attachments & manual check notification**:
  - Created `src/features/emails/components/skipped-attachments-badge.tsx` showing `"N pièce(s) jointe(s) non lue(s) par l’IA"` with plain-word translated reasons in FR, EN, and AR.
  - Wired into the student Emails tab / email card (`student-email-row-card.tsx`), `/emails/to-check` (`email-to-check-card.tsx`), and `/digest` (`daily-digest-view.tsx`).
  - Added `emitManualAttachmentNotification()` in `classify-helpers.ts` triggered from `classify-job.ts` when a personal sender has a sensitive skipped attachment or a `payment_requested` email has a skipped attachment.

## 2. Files Created, Changed or Deleted, and Migrations Added
**Migrations:** None (reused `emails.ai_attachment_meta` from Module 15C).

**Created:**
- `src/features/emails/ai/sender-class.ts`
- `src/features/emails/components/skipped-attachments-badge.tsx`
- `tests/unit/module15d-sender-attachments.test.ts`
- `tests/e2e/module-15d-skipped-attachments.spec.ts`

**Modified:**
- `docs/SPEC.md` (rule 22 owner decision, 2026-12-20)
- `README.md` (`Security` section owner decision + IBAN masking note)
- `src/features/emails/ai/attachment-reader.ts` (sender-aware blocklists, `getAttachmentSkipReason`, `needsManualAttachmentReview`, `senderClass` in audit meta)
- `src/features/emails/ai/classify-helpers.ts` (`email_domains` loaded, `maskIbansInText` on notification body, `emitManualAttachmentNotification`)
- `src/features/emails/ai/classify-job.ts` (computes `senderClass`, passes to attachment reader, triggers manual check notification)
- `src/features/emails/types.ts` (`AiAttachmentAuditMetaClient`, `aiAttachmentMeta` on `EmailListItem`)
- `src/features/emails/queries.ts`, `src/features/emails/queries-to-check.ts` (select and map `ai_attachment_meta`)
- `src/features/emails/digest-queries.ts` (select `ai_attachment_meta`, mask IBANs in `summary` and `bodyText`)
- `src/features/emails/components/student-email-row-card.tsx`, `src/features/emails/components/email-to-check-card.tsx`, `src/features/emails/components/daily-digest-view.tsx` (render `SkippedAttachmentsBadge`)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (`emails.skippedAttachments`)

## 3. Commands Run (Real Results)
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
- `npm run build` (`next build`): **passed** (102/102 routes)
- `npm run test` (`vitest run`): **passed** (55/55 files, 150/150 tests, 239.79s)
- `npm run test:e2e` (sequential, `workers: 1`): **passed** (19/19 tests, 6.8m)

## 4. "Done when" Checklist
- [x] `docs/SPEC.md` rule 22 and `README.md` Security updated with the exact 2026-12-20 rule.
- [x] Organisation sender + `scan001.pdf` / `facture_2027.pdf` read; payment task created without marking paid; IBAN masked in notification — verified by `module15d-sender-attachments.test.ts`.
- [x] Organisation sender + `Passport_scan.jpg` skipped (`sensitive_filename`) — verified by `module15d-sender-attachments.test.ts`.
- [x] Student sender + `facture.pdf` skipped + manual review notification triggered — verified by `module15d-sender-attachments.test.ts`.
- [x] Gmail sender + `document.pdf` skipped (`not_decision_document`) — verified by `module15d-sender-attachments.test.ts`.
- [x] Skipped attachment badge & plain-word reasons visible in FR and AR across Emails tab, `/emails/to-check`, and `/digest` — verified by `module-15d-skipped-attachments.spec.ts`.
- [x] Lint (0 warnings), typecheck, Vitest (55/55), build, and Playwright (19/19 sequential) all green.

## 5. Skills Used
- None extra needed (reused existing design system `Badge` token component and `messages/*.json` conventions).

## 6. Differences from SPEC and Decisions Taken
- Extracted `getAttachmentSkipReason()` in `attachment-reader.ts` and `isBlockedSenderEmail()` / `isInboxOrPersonalDomain()` in `sender-class.ts` to satisfy the ESLint complexity cap (<=12).
- `IBAN` masking hides all characters except the last 4 in both notification bodies and `/digest` summaries/body previews.

## 7. Problems, Known Limits & Open Questions
- None. All existing and new checks passed on the first full run after complexity extraction.

## 8. Manual Steps Required
- None.

## 9. How to Test It Yourself
1. Open a student's Emails tab, `/fr/emails/to-check`, `/fr/digest`, or `/ar/digest` for an email with `ai_attachment_meta.skipped` entries to see the warning badge and translated plain-word reason.
2. Run `npx vitest run tests/unit/module15d-sender-attachments.test.ts` to verify every sender-class and IBAN masking rule.
