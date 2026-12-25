# Module 17B Report — Last Chat Fixes, Official Cerfa 14571*06 Preset & AI Help for the University Catalog

## 1. Summary
Three separate commits on `master` (from `ed4ffac`):
1. **Part A (`b3b2bcc`)**: `fix: chat panel reload, scope guard, compaction, redaction, scroll and paging` — fixed drawer reopen losing conversation, relaxed deterministic scope guard for mixed sentences with study-abroad terms (expanded eval set from 44 to 62 questions), chunked compaction batches without slicing messages, Unicode Arabic redaction, reload on Stop/error, smart scroll + `"New answer"` button, `context_tokens` from last step, and 500-row paging in `listMessagesAfterSummary`.
2. **Part B (`ca27645`)**: `fix: official Cerfa 14571-06 preset, conditional rules, and detector fixes` — exact SHA-256 preset for official Cerfa `14571*06` (zero AI call on upload, 32/32 answered, 0 warnings), 8 new fixed PDF data keys, conditional skipping rules (`Q2`, `Q7b`, `Q10` 18+, `Q20`, `Q29c–Q32c`), duration/label matching in `choice-codes.ts`, `latinOnly` Arabic guard, font size `9` + top-aligned wrapping, height-aware `seen` key + line-band areas + right-side reserved check, and visually inspected 3 rendered pages.
3. **Part C (this commit)**: `Module 17B: catalog AI draft, translations, domain suggestions and docs` — `university_translations` & `dismissed_university_domains` migration + RLS, `"Fill from text"` AI draft panel with side-by-side diff & quote, duplicate check before save, unknown eligible organisation email domain suggestions (`Add this university` / `Dismiss`) wired on `/digest` and student email reading pane + `?domain=` prefill on `/universities/new`, cached verified FR/AR translation card (`source_hash` + fact preservation guard), `getUniversityTool` returning `translations`, `docs/SPEC.md` updated (rule 16 + A10), `docs/reports/module-17.md` corrected (B6 + C1), `scripts/eval-chat-real.ts` extended to all 62 questions, and Playwright E2E screenshots.

## 2. Files Created, Changed or Deleted, and Migrations Added
**Migration added (applied to `qefnicuuhtnakbuiujuq`, types regenerated):**
- `supabase/migrations/20261225020000_module17b_catalog_ai.sql` (`university_translations`, `dismissed_university_domains`, RLS with `(select ...)` helpers, FK indexes)

**Created (Part C):**
- `src/features/universities/ai/schemas.ts`, `translation-guard.ts`, `email-domain-suggestions.ts`, `duplicate-check.ts`, `extract-university.ts`, `translate-university.ts`
- `src/features/universities/ai-actions.ts`
- `src/features/universities/components/fill-from-text-panel.tsx`, `university-translation-card.tsx`, `domain-suggestion-bar.tsx`, `university-form-helpers.tsx`, `university-reference-banner.tsx`
- `src/features/emails/domain-sets.ts`
- `tests/unit/module17b-catalog-ai.test.ts`
- `tests/rls/module17b-catalog-ai-rls.test.ts`
- `tests/e2e/module-17b-catalog-ai.spec.ts`
- `docs/reports/module-17b/panel-reopened.png`, `fill-from-text-fr-desktop.png`, `fill-from-text-dark.png`, `fill-from-text-ar-mobile.png`, `translation-card.png` (plus `cerfa-page-{1,2,3}.png` committed in `ca27645`)
- `docs/reports/module-17b.md`

**Modified (Part C):**
- `src/features/universities/components/university-form-view.tsx`, `university-detail-view.tsx`, `src/features/universities/index.ts`
- `src/app/[locale]/(app)/universities/new/page.tsx`, `universities/[id]/page.tsx`, `digest/page.tsx`
- `src/features/emails/digest-queries.ts`, `queries-student.ts`, `types.ts`, `components/daily-digest-view.tsx`, `components/mail/email-reading-pane.tsx` (single minimal line slot, zero restyling of student page)
- `src/features/assistant/tools/email-catalog-tools.ts`
- `src/features/pdf-forms/components/forms-preview-panel.tsx` (extracted `MissingQuestionCard` to satisfy ESLint 50-line limit)
- `src/lib/supabase/database.types.ts` (regenerated)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (key-by-key `universities.aiCatalog.*`)
- `scripts/eval-chat-real.ts`, `docs/SPEC.md`, `docs/reports/module-17.md`
- `tests/e2e/module-10b.spec.ts` (line 137 heading click fix), `module-16c-pdf-forms.spec.ts` (wait for save before reload + exact toast match), `module-17-assistant.spec.ts` (A1 reopen persistence + `panel-reopened.png`)

## 3. Commands Run (Real Results)
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings across entire repo)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
- `npm run test` (`vitest run`): **passed — 79/79 files, 225/225 tests** (275.26s), including `module17b-catalog-ai.test.ts` (4/4), `module17b-catalog-ai-rls.test.ts` (1/1), `translation-namespaces.test.ts` (1/1), `sql-audit-regression.test.ts` (1/1), `module17b-cerfa-preset.test.ts` (4/4), `module17-part-a-fixes.test.ts` (4/4), `chat-eval.test.ts` (1/1), `chat-behavior-eval.test.ts` (7/7)
- `npm run build` (`next build`): **passed** (108/108 routes compiled cleanly; re-run after 2 screenshot polish fixes also passed cleanly)
- `npx playwright test --workers=1`:
  - Full run: **27/29 passed** (`module-17-assistant.spec.ts` 13.4s, `module-17b-catalog-ai.spec.ts` 7.2s, `module-10b.spec.ts` passed)
  - Re-run after `build` of the 2 failed specs + refreshed `module-17b-catalog-ai.spec.ts`:
    - `module-16-notes-and-templates.spec.ts`: **passed (18.5s)**
    - `module-17b-catalog-ai.spec.ts`: **passed (7.2s)**
    - `module-16c-pdf-forms.spec.ts`: **passed (45.9s)** after adding `{ exact: true }` on toast assertion
  - Effective result: **29/29 specs passed**
- `npx tsx scripts/cleanup-test-accounts.ts`: **passed** (only the 5 permanent demo employees exist; zero leftover test accounts)
- `npx tsx --env-file=.env.local --conditions=react-server scripts/eval-chat-real.ts` (62 questions): **NOT TESTED** (killed after 180s with no output — free OpenRouter proxy stalled/rate-limited across 62 calls)

## 4. Honest Checklist
### Part A — Last Chat Fixes (`b3b2bcc`)
- [x] **A1**: Drawer reloads fresh bundle on reopen, keys `AssistantChatPanel` by thread ID + load sequence. Proven by `tests/e2e/module-17-assistant.spec.ts` (Escape + reopen keeps `"Bonjour"` message and **1 row** in `chat_threads`, screenshot `panel-reopened.png`).
- [x] **A2**: Mixed sentences containing study-abroad terms route to `AI_FAST_MODEL` (fail-open to `"agency"`); 62 questions in `tests/ai-eval/questions.json`. Proven by `chat-eval.test.ts` & `module17-part-a-fixes.test.ts`.
- [x] **A3**: Compaction batches ~24k chars without slicing messages at 600 chars; asks once to shorten if > 7,500 chars.
- [x] **A4**: Unicode Arabic redaction + filler words + spaced IBAN/RIB; keeps `Campus France TN2612345`, `medecin Dupont`, `vaccin obligatoire`, `passport valid until 2031`, `mot de passe oublié`.
- [x] **A5**: Reloads thread messages after Stop or stream error.
- [x] **A6**: Auto-scroll on send + logical `"New answer"` button when scrolled up.
- [x] **A7**: `context_tokens` uses `steps.at(-1)?.usage?.inputTokens` while keeping `totalUsage` for cost logging.
- [x] **A8**: `listMessagesAfterSummary` pages in 500-row chunks (unit tested with 1,300 rows).

### Part B — Official Cerfa 14571*06 (`ca27645`)
- [x] **B2**: Exact SHA-256 preset recognised with 0 AI calls. **Note**: `"Use the verified mapping"` confirm button in `student-forms-workspace.tsx` when `presetAvailable: true` is **NOT DONE** (`upload/route.ts` already returns `presetAvailable: true`).
- [x] **B3–B8**: 8 new fixed data keys, conditional skipping, month-number duration/label matching, no double-X ticks, `latinOnly` Arabic guard, font size `9` + top-aligned wrapping, height-aware `seen` key + line-band areas + reserved admin column check. Proven by `module17b-cerfa-preset.test.ts` (4/4).
- [x] **B9**: All 3 rendered pages visually verified (`cerfa-page-1.png`, `cerfa-page-2.png`, `cerfa-page-3.png`: `filled=32 answered=32/32 missing=0 warnings=0`).

### Part C — Module 17B Catalog AI
- **C1**: `"Fill from text"` panel (`AI_STRONG_MODEL`, `<untrusted_page_text>`, 30,000-char limit, diff with old/new/quote keeping existing values by default, `unknownFields` note, nothing saved until Save). *(Corrected in Module 18 review: `b14c905` discarded extracted fee/documents/programs on save and skipped quote verification; fixed in `d5bee32`.)*
- [x] **C2**: Duplicate check before save (`same_domain` / `similar_name`) with `"Open existing"` and `"Add anyway"`. *(Corrected in Module 18 review: banner was out of sight above form; moved beside Save button with focus in `d5bee32`.)*
- **C3**: Unknown eligible organisation domain suggestions (`dedupeDomainSuggestions`, wired on `/digest` and student email reading pane, `"Dismiss"` persists, `?domain=` prefills). *(Corrected in Module 18 review: `b14c905` still suggested visa centres/embassies/social/personal country TLDs/subdomains and ignored `?fromEmail=`; fixed in `d5bee32`.)*
- **C4–C5**: Cached FR/AR translation card (`source_hash` staleness badge, `"Show original"` toggle). *(Corrected in Module 18 review: `b14c905` translation guard missed written dates, `€75`/`euros`, scores like `6.5`, document counts, and misflagged lowercase `act`; fixed with strict bidirectional checks in `d5bee32`.)*
- **A1 / A5 (from Module 17B review)**: *(Corrected in Module 18 review: `data:` preview URL was blocked by CSP and `handleExistingHash` returned old DB rows when RLS blocked update; fixed in `0e6e190` with `blob:` URL + `"Open in a new tab"` and server-enforced verified preset filling.)*
- [x] **C6**: `getUniversityTool` returns `translations`.
- [x] **Dropped item**: PDF file upload inside chat composer (old B8 e) — **dropped by the reviewer**.
- **NOT TESTED**: Real-model 62-question eval (`scripts/eval-chat-real.ts` stalled on free OpenRouter proxy after 180s).
- **NOT DONE**: Live `"Extract draft"` and `"Translate"` button clicks against a real Anthropic API key (verified structurally with fake/unit tests and UI E2E renders; real key test pending production key).

## 5. Screenshots (Visually Inspected)
- `docs/reports/module-17b/panel-reopened.png` — student chip, test-AI banner, `"Bonjour"` + assistant greeting intact after Escape & reopen (single thread).
- `docs/reports/module-17b/cerfa-page-1.png` (and 2, 3) — official Cerfa 14571*06 rendered 32/32, Q22 filled, Q16 fitted, zero reserved areas touched.
- `docs/reports/module-17b/fill-from-text-fr-desktop.png` — FR desktop light, `?domain=example-uni.eu` prefilled.
- `docs/reports/module-17b/fill-from-text-dark.png` — FR desktop dark, Trust Blue contrast clean.
- `docs/reports/module-17b/fill-from-text-ar-mobile.png` — AR RTL 390 px mobile; `0 / 30 000` counter fixed to `dir="ltr"`.
- `docs/reports/module-17b/translation-card.png` — university detail dark mode; `"Traduction des conditions"` header aligned horizontally with FR/AR buttons.

## 6. Skills Used
- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py "AI draft form diff modal suggestion translate" --domain ux`).

## 7. Differences from SPEC and Decisions Taken
- Added `src/features/emails/domain-sets.ts` (`server-only`) so `digest-queries.ts` and `queries-student.ts` share domain loading without importing server code via `universities/index.ts`.
- Split `university-form-helpers.tsx` and `university-reference-banner.tsx` out to keep all files <= 250 lines and zero ESLint warnings.
- Restored regenerated `docs/reports/screenshots/module-10c/*` and `docs/reports/module-17/chat-*.png` before committing.

## 8. Problems, Known Limits & Open Questions
- `student-forms-workspace.tsx` does not yet render a `"Use the verified mapping"` confirm button when `presetAvailable: true` on a human-edited Cerfa template.
- `scripts/eval-chat-real.ts` timed out on the free OpenRouter proxy; re-run once an official `ANTHROPIC_API_KEY` is configured.
- `university_translations` writes are open to all active staff (matching `universities` edit permissions).

## 9. Manual Steps Required
- None to run tests or use the base app. To test live `"Fill from text"`, `"Translate"`, and real 62-question eval, set an official `ANTHROPIC_API_KEY` (and remove `ANTHROPIC_BASE_URL`) in `.env.local`.

## 10. How to Test It Yourself
1. Open `/fr/students/<any-id>`, open Assistant drawer, send `"Bonjour"`, press `Escape`, reopen → same conversation, 1 thread.
2. Open `/fr/universities/new?domain=example-uni.eu` → `https://example-uni.eu` prefilled, `"Remplir depuis un texte"` panel visible.
3. Open any university page with `how_to_apply` set → `"Traduction des conditions"` card at top under `Fiche établissement`.
4. Run `npx vitest run tests/unit/module17b-catalog-ai.test.ts tests/rls/module17b-catalog-ai-rls.test.ts`.
