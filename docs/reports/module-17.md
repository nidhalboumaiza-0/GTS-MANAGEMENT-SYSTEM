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