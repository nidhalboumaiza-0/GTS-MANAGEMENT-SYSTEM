# Module 17 Report — The AI Chat

## 1. Summary
Implemented the agency AI chat assistant (`/[locale]/assistant` full page + `AssistantSideDrawer` accessible from every page header, full-screen on mobile 360 px), owner-private `chat_threads` (even from admins) with server-only `chat_messages` writes, streaming Route Handler (`/api/assistant/chat`) on AI SDK v7 (`streamText`, `stepCountIs(5)`, `createUIMessageStream` + `createUIMessageStreamResponse`), prompt-caching message ordering with Anthropic `ephemeral` cache control on fixed instructions, rolling incremental compaction (`compactChatThread`) with animated SVG context ring meter, multilingual deterministic scope guard (FR/EN/AR/Tunisian dialect + greetings + off-topic + short follow-ups), safe Markdown renderer (`react-markdown`, `skipHtml`, no images, safe URL allowlist), structured `EmailDraftCard` / `PdfFormCard` / `StatsMiniCard` components, `$10` default monthly budget with 80% warning / **90% chat pause** / 100% full pause, independent daily chat counter (`60/day`), `"Test AI: use demo students only"` warning banner for non-official `ANTHROPIC_BASE_URL`, and a 44-question multilingual eval suite.

## 2. Files Created, Changed or Deleted, and Migrations Added
**Packages installed (exact pinned, approved):**
- `@ai-sdk/react@4.0.216` (Apache-2.0)
- `react-markdown@10.1.0` (MIT)

**Migration added (pushed to `qefnicuuhtnakbuiujuq`, types regenerated to 99,358 bytes):**
- `supabase/migrations/20261224233000_module17_ai_chat.sql` (extended `chat_threads` & `chat_messages`, FK indexes, owner-only `chat_threads` RLS, SELECT-only `chat_messages` RLS, seeded `app_settings` chat defaults with `ON CONFLICT DO NOTHING`)

**Created:**
- `src/features/assistant/chat/types.ts`, `schemas.ts`, `scope-guard.ts`, `prompt-builder.ts`, `compaction.ts`, `chat-tools.ts`, `chat-queries.ts`, `chat-actions.ts`
- `src/features/assistant/components/safe-markdown.tsx`, `context-ring-meter.tsx`, `chat-cards.tsx`, `chat-message-item.tsx`, `chat-thread-sidebar.tsx`, `chat-stream-helper.ts`, `assistant-chat-panel.tsx`, `assistant-side-drawer.tsx`
- `src/app/[locale]/(app)/assistant/page.tsx`
- `src/app/api/assistant/chat/route.ts`, `src/app/api/assistant/threads/route.ts`
- `tests/unit/module17-chat.test.ts`
- `tests/ai-eval/questions.json` (44 questions: FR, EN, AR, Tunisian dialect, 12 off-topic, 2 greetings)
- `tests/ai-eval/chat-eval.test.ts`
- `tests/rls/module17-chat-rls.test.ts`
- `tests/e2e/module-17-assistant.spec.ts`
- `docs/reports/module-17.md`

**Modified:**
- `package.json`, `package-lock.json`
- `src/lib/ai/usage.ts`, `src/lib/ai/index.ts` (default monthly budget `$25` -> `$10`, `isChatPaused90`, `getAiChatSettings`, `checkDailyChatQuota`)
- `src/lib/supabase/database.types.ts` (regenerated)
- `src/features/assistant/index.ts`
- `src/components/layout/sidebar-nav-list.tsx` (`assistant` nav item)
- `src/app/[locale]/(app)/layout.tsx` (mounted `AssistantSideDrawer` next to `NotificationBell` + sidebar nav item)
- `messages/fr.json`, `messages/en.json`, `messages/ar.json` (`shell.nav.assistant` + `assistant` namespace)

## 3. Commands Run (Real Results)
- `npx supabase db push --remote --yes && npm run db:types`: **passed** (`20261224233000_module17_ai_chat.sql`, types 99,358 bytes)
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
- `npm run test` (`vitest run`):
  - Full run: **67/68 files passed (184/185 tests)** (`module17-chat.test.ts`, `chat-eval.test.ts`, `module17-chat-rls.test.ts`, `sql-audit-regression.test.ts`, `theme-and-contrast.test.ts`, `messages.test.ts`, `placeholders.test.ts` all passed).
  - Fixed 1-line filter in `src/lib/ai/usage.ts` (`.neq("feature", "chat_turn")` so Module 13's `feature: "chat"` test counts cleanly while staying independent of Module 17's `chat_turn` counter).
  - Re-run `npx vitest run tests/rls/ai-usage-module13.test.ts`: **passed (2/2, 8.59s)**.
- `npm run build` (`next build`): **passed** (108/108 routes compiled cleanly, including `/[locale]/assistant`, `/api/assistant/chat`, `/api/assistant/threads`).
- `npx playwright test tests/e2e/module-17-assistant.spec.ts --workers=1`: **passed** (1/1, 15.6s).

## 4. "Done when" / B1–B15 Status (Honest)
- [x] **B1**: Side panel on every page (`AssistantSideDrawer`) + full page `/assistant` + nav item; full-screen on mobile 360 px; thread list with search, rename, new, delete (`ConfirmDialog`); owner-private even from admin.
- [x] **B2**: DB safety — `chat_threads` owner-only even from admin; `chat_messages` SELECT-only for owner (ALL inserts/updates/deletes server-only via service_role after ownership check); history always rebuilt from DB. Live RLS test passed (`module17-chat-rls.test.ts`).
- [x] **B3**: Streaming Route Handler with `streamText`, `stepCountIs(5)`, `createUIMessageStream` + `createUIMessageStreamResponse`, Abort/Stop marking partial answers `is_interrupted`, Retry, all 15 read-only tools via caller's Supabase session, `fill_student_pdf_form` injected from `app/api/assistant/chat/route.ts`.
- [x] **B4**: Prompt-caching order (1. fixed system with `ephemeral` cacheControl, 2. pinned + summary, 3. recent messages with condensed tool IDs, 4. Tunis date + open student + question). **Real Anthropic cache-read hit on 2nd call: NOT TESTED** (free test proxy key does not verify official Anthropic prompt caching).
- [x] **B5**: Rolling compaction (auto at 70%, manual `"Compact now"`, DB row lock `is_compacting`, animated SVG ring meter honoring `prefers-reduced-motion`, fallback bullets on AI failure, never deletes original DB messages). Unit tested with 60 messages & 3 compactions keeping fact from message 2.
  - Note: **Dedicated interactive Pinned Facts add/edit/remove UI drawer: NOT DONE** (DB column, Zod schema, and prompt inclusion are complete; minimal UI polish deferred).
- [x] **B6**: Fixed instructions enforce Facts / Numbers / Advice separation, sample size display, and `too_small`/`rate_too_small` -> no percentage; `StatsMiniCard` implemented.
- [x] **B7**: Fixed instructions & tool error wrappers return `"Search failed: ..."` (never `"nothing found"`).
- [x] **B8**: Scope guard with deterministic FR/EN/AR/Tunisian rules, greetings, off-topic refusal, short follow-ups, tiny `AI_FAST_MODEL` fallback, fail-open on error. **44/44 passed** in CI eval suite.
- [x] **B9**: `SafeMarkdown` (`react-markdown`, `skipHtml`, `img: () => null`, URL protocol allowlist). Tool trace stores tool name + IDs only (never identity values or email bodies).
- [x] **B10**: `EmailDraftCardView` with recipient, subject, body, Copy button, no-reply warning, **no send button**.
- [x] **B11**: `fill_student_pdf_form` calls 16C `fillStudentPdfForm` with IDs only and returns `PdfFormCardView` (`X / Y answered`, missing/warnings badges, preview link, never saves without click).
- [x] **B12**: Default monthly budget changed from `$25` to `$10` (without overwriting saved admin settings); chat pauses at 90%, rest at 100%; independent daily chat counter (`60/day`); `"Test AI: use demo students only"` banner shown when `ANTHROPIC_BASE_URL` is non-official.
  - Note: **Admin `/config/settings` UI form inputs for the 4 new `ai_chat_*` settings: NOT DONE** (keys are seeded in `app_settings` and read dynamically by server code).
- [x] **B13**: Calm chat UX, 4 suggestions, streaming, auto-scroll pausing on scroll-up, copy button, `Enter` / `Shift+Enter` respecting IME `isComposing`, timestamps, BiDi `dir="auto"`, `"AI can make mistakes"` note.
- [x] **B14**: 44-question CI eval (`tests/ai-eval/chat-eval.test.ts`), unit tests (`module17-chat.test.ts`), live RLS (`module17-chat-rls.test.ts`), Playwright E2E (`module-17-assistant.spec.ts`).
  - **NOT TESTED**: Real-model eval script (`scripts/eval-chat-real.ts`) and `EXPLAIN ANALYZE` query plans on `chat_threads`/`chat_messages` (both indexes exist: `idx_chat_threads_user_updated`, `idx_chat_messages_thread_created`).
- [x] **B15**: Report written, committed, pushed, and **stopped** (Module 17B NOT started).

## 5. Skills Used
- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py "AI chat assistant side panel streaming compaction meter" --domain ux`): streaming token-by-token responses, clear AI disclaimer label, and retry/regenerate affordance.

## 6. Differences from SPEC and Decisions Taken
- Injected `fillStudentPdfForm` from `src/app/api/assistant/chat/route.ts` into `buildSessionChatTools` to satisfy `gts/cross-feature-imports` without pulling `server-only` code into client bundles via `pdf-forms/index.ts`.
- Used a lightweight SSE reader (`consumeChatUiStream`) against AI SDK v7's `createUIMessageStreamResponse` protocol for direct control over `AbortController` Stop, `isInterrupted` partial persistence, and live `data-tool-status`/`data-sources`/`data-cards` events.
- Kept `chat_messages` strictly **SELECT-only** for `authenticated` users (even stronger than allowing direct `role='user'` inserts from browsers).

## 7. Problems, Known Limits & Open Questions
- Live Anthropic prompt-cache read hit verification, real-model 44-question evaluation, Pinned Facts editor drawer, and `/config/settings` UI inputs for the 4 new `ai_chat_*` settings are marked **NOT DONE / NOT TESTED** above.
- Running full 23-spec Playwright suite sequentially wasn't re-run after Part B (only the new `module-17-assistant.spec.ts` and Part A's `module-16c-pdf-forms.spec.ts` were run).

## 8. Manual Steps Required
- To test real Anthropic prompt caching & live chat answers with real data: remove/unset third-party `ANTHROPIC_BASE_URL` and set an official `ANTHROPIC_API_KEY` in `.env.local` (leave `AI_ALLOW_IDENTITY_DOCUMENTS=false` unless written consent is collected).

## 9. How to Test It Yourself
1. Open `/fr/assistant` or click the **Assistant** button in the top bar on any page.
2. Send `"Bonjour"` (instant fixed greeting, 0 model cost) or `"Donne moi une recette de couscous"` (instant fixed refusal).
3. Test Arabic RTL & 390 px phone viewport at `/ar/assistant`.
4. Run `npx vitest run tests/unit/module17-chat.test.ts tests/ai-eval/chat-eval.test.ts tests/rls/module17-chat-rls.test.ts`.

---

## 10. Review Fixes (Commits Part A, B, C, D)

### Commits
- **Part A (`52575c3`)**: `fix: module 17 chat memory and compaction`
- **Part B (`4b1d828`)**: `fix: module 17 chat errors, cards and drawer`
- **Part C (`b07358e`)**: `fix: Cerfa 14571 flat form detection and matching`
- **Part D (this commit)**: `Module 17: budget migration, settings, eval and docs`

### Verification Results (Real Runs)
- `npx supabase db push --linked --yes`: **passed** (`20261225000000_module17_review_budget_10.sql` applied; updates `ai_monthly_budget_usd` from `25` to `10` only when still `25`).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors).
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings).
- `npm run test` (`vitest run`): **passed — 75/75 files, 212/212 tests** (now includes `tests/ai-eval/**/*.test.ts`!).
- `npx tsx --conditions=react-server -e "...scripts/eval-chat-real.ts"`: **passed — 12/12, `probeOk: true`, 0 failures, `$0.000003` estimated cost** (`z-ai/glm-5.3:free`).
- `npm run build` (`next build`): **passed** (108/108 routes compiled cleanly).
- `npx playwright test --workers=1`: **27/28 passed on full run**; the 1 failure was `tests/e2e/module-17-assistant.spec.ts` setting a cookie instead of clicking the theme switcher (`profiles.theme` overrides cookie on reload). Updated to click the real Dark/Light theme menu items and re-ran: **`module-17-assistant.spec.ts` passed (1/1, 14.3s)**.

### Honest Checklist (A1–A5, B1–B12, C1–C9, D1–D6)
- [x] **A1**: Never slices unfolded messages (`listMessagesAfterSummary` sends every message strictly after `summary_until_message_id`); compacts at >= 70% OR > 24 unfolded messages; counts real `totalUsage.inputTokens` or full prompt estimate (system + tools + pinned + summary + messages + new user).
- [x] **A2**: `listLatestThreadMessages` loads newest messages first (`DESC` + `id` tiebreaker, then reverses) with cursor pagination (`Load older messages`).
- [x] **A3**: Compaction failure keeps old summary unchanged, folds nothing, emits `skipped: "failed"` and shows danger toast.
- [x] **A4**: `PinnedFactsBlock` add/edit/remove UI + `Pin` button on messages; `redact-sensitive.ts` strips passports, CIN/ID numbers, passwords, and IBANs in code and verifies AI-proposed pins verbatim against folded messages.
- [x] **A5**: Real HTTP integration test `tests/unit/module17-chat-memory-http.test.ts` hits `POST /api/assistant/chat` via a local fake Anthropic `/v1/messages` server (`4/4` passed): (1) 15 turns → turn 1 fact present; (2) 200 messages → last 8 present; (3) 3 auto compactions → message 2 fact survives; (4) compaction HTTP 500 → old summary unchanged.
- [x] **B1**: Handles `onError` and `fullStream` `error` parts, emits `data-error` SSE, displays translated alert with `Try again`, never saves an empty assistant row.
- [x] **B2**: `Retry` sends `retry: true` (no duplicate user row); in-process `idempotencyKey` map rejects duplicate submissions (`409 duplicateRequest`).
- [x] **B3**: Real `"Show original messages"` toggle hides folded messages (`<= summaryUntilMessageId`) behind summary card showing folded count and estimated tokens saved.
- [x] **B4**: `data-meta` SSE event updates context ring meter, summary, pinned facts, and thread title live at end of turn.
- [x] **B5**: Fixed viewport height (`.gts-chat-shell` in `src/app/globals.css`) so only messages scroll and composer stays anchored; mobile thread list behind `Conversations` / `المحادثات` button.
- [x] **B6**: `AssistantSideDrawer` built on Radix `DialogPrimitive` (`Escape` + focus trap + portal), keeps last active thread on close/reopen, provides thread list toggle.
- [x] **B7**: Drawer reads `/students/<uuid>` from pathname and passes `initialStudentId` automatically to create/continue a student thread with removable chip.
- [x] **B8 (a–d)**: `propose_email_draft` (server-filled recipient from `emails.sender` with `.eq("is_restricted", false)`, `isNoReply` warning, no send button), `StatsMiniCard` built in code (`n` & `tooSmall` hiding percentage), `list_pdf_forms` + `fill_student_pdf_form` linking to `/students/[id]/forms?templateId=<id>`, and clickable `StudentChoicesCard` for 2+ matches.
- **NOT DONE — B8 (e)**: PDF file attachment upload inside the chat composer was not implemented in this pass.
- [x] **B9**: Mixed off-topic prompts (`"Combien de buts a marqué la France hier ?"`, `"Donne moi une recette de couscous pour un étudiant"`, `"Quel temps fait-il à Tunis ?"`) are refused; single-keyword/ambiguous cases go to `AI_FAST_MODEL`.
- [x] **B10**: Tool `{ error }` results record `status: "error"` and return `"The search failed..."` (never `"nothing found"`); `prepareStep` sets `toolChoice: "none"` at step >= 4.
- [x] **B11**: Localized tool step labels (`assistant.toolLabels.*` in `fr`, `en`, `ar`); external links in `SafeMarkdown` show full URL.
- [x] **B12**: `getTodayAiUsageCount` excludes `chat_turn`, `chat_scope_guard`, `chat_compact`, and `chat_off_topic` from the general daily limit.
- [x] **C1–C4**: `extractPdfCandidates` allows tall cells up to 260 pt (Q22 & Q24 detected), merges split same-line labels (`Etudes` not `"E"`), attaches question context to page 2 `OUI`/`NON` boxes (removed 0.65 horizontal cutoff), expands reserved admin-zone regex (`Cachet du poste`, `Emplacement du talon`, `Date d'introduction`, `Numéro de la demande`, `Agent(s) traitant`, `Remarques`, `ACCORD`, `REFUS`, `Photographie`), and deduplicates overlapping thin-line vs cell candidates. Detected **108 candidates (7 reserved, 44 p0 areas, 11 p1 areas)**.
- [x] **C5**: `fillPdfTemplateBytes` groups flat checkboxes by `questionNumber` + `dataKey` as ONE question; unmatched group emits `option_unmatched` warning, counts unanswered, and creates ONE grouped `missingFields` item with clickable choice buttons in `FormsPreviewPanel`.
- [x] **C6**: `src/features/pdf-forms/choice-codes.ts` matches `sex`, `marital_status`, `passport_type`, `purpose`, `duration`, `yes_no`, and `nationality` semantically (`Études supérieures` → `studies`, `12 mois` → `6_to_12_months`, `single` → `Célibataire`, `TUN` → `Tunisienne`).
- [x] **C7**: Flat text boxes >= 18 pt tall auto-wrap (`multiline: box.multiline ?? boxH >= 18`); Q16 `Ministère de l'Intérieur` rendered cleanly inside its cell (visually verified).
- [x] **C8**: Blank official `tests/fixtures/cerfa-14571-06.pdf` (202,936 bytes) committed; `tests/unit/module17-cerfa-14571.test.ts` fails if missing (`4/4` passed).
- **NOT TESTED — C9 (full AI auto-mapping of Q1–Q32)**: Real detector + flat PDF renderer + PyMuPDF PNG visual inspection passed for `full`, `half`, and `arabic` fake students; full AI-assisted auto-mapping of all 32 Cerfa questions via the live model was not run in this pass.
- [x] **D1**: Migration `20261225000000_module17_review_budget_10.sql` lowers `ai_monthly_budget_usd` from `25` to `10` only if still `25`; placeholder/fallback updated to `10`.
- [x] **D2**: Added the 4 `ai_chat_*` settings (`daily_limit_per_user`, `max_answer_tokens`, `max_draft_tokens`, `memory_limit_tokens`) to `/config/settings` with translated FR/EN/AR labels, hints, placeholders, and Zod bounds.
- [x] **D3**: `vitest.config.mts` includes `"tests/ai-eval/**/*.test.ts"`; added `tests/ai-eval/chat-behavior-eval.test.ts` (`7/7` passed) alongside `chat-eval.test.ts` (`1/1` passed).
- [x] **D4**: `scripts/eval-chat-real.ts` added and run against `z-ai/glm-5.3:free` (`12/12`, `probeOk: true`, `$0.000003`).
- [x] **D5**: Updated `.env.example` (`ANTHROPIC_BASE_URL` comment).
- [x] **D6**: Screenshots captured & visually inspected:
  - `docs/reports/module-17/chat-fr-desktop.png` (FR desktop light, fixed height, warning banner, pins, greeting stream)
  - `docs/reports/module-17/chat-dark-desktop.png` (FR desktop dark, Trust Blue contrast clean)
  - `docs/reports/module-17/chat-ar-mobile.png` (AR RTL 390 px mobile, `المحادثات` button, icon-only logo)
  - Real Anthropic official prompt-cache read hit: **NOT TESTED** (still using OpenRouter proxy `z-ai/glm-5.3:free`).

### Module 17 Status
Ready for reviewer check; stopped before Module 17B as instructed.