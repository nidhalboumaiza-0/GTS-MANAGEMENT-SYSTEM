# Module 13B Report — Claude Models and AI Budget

## 1. Summary
Switched the language AI provider layer in `src/lib/ai/` from Groq chat/summary models to Anthropic Claude (`@ai-sdk/anthropic`) configured exclusively via `AI_FAST_MODEL` (`claude-haiku-5-5`) and `AI_STRONG_MODEL` (`claude-sonnet-5-5`) using `ANTHROPIC_API_KEY`, while keeping Groq (`GROQ_API_KEY`, `GROQ_STT_MODEL`) solely for voice transcription. Added Anthropic ephemeral prompt caching on system instructions placed first via AI SDK `instructions`, multimodal PDF/image support, cache/cost/off-topic accounting (`cached_tokens`, `cost_usd`, `off_topic`) on `ai_usage`, a `ai_monthly_budget_usd` ceiling editable in `/config/settings` with 80% warning and 100% pause/Resume controls, and a new admin-only `/config/ai-usage` dashboard.

## 2. Files Created, Changed or Deleted, and Migrations Added

### Migration
- [20261218170000_module13b_claude_budget.sql](file:///f:/GTS%20Management/supabase/migrations/20261218170000_module13b_claude_budget.sql) (pushed to remote project `qefnicuuhtnakbuiujuq`):
  - Added `cached_tokens`, `cost_usd`, `off_topic`, and `idx_ai_usage_created_feature` to `ai_usage` (existing strict SELECT/block-mutations RLS unchanged).
  - Replaced `record_ai_usage(...)` to store `cached_tokens`, `cost_usd`, `off_topic` and invoke `_check_and_log_ai_budget_thresholds(actor_id)`.
  - Seeded `app_settings` key `ai_monthly_budget_usd` (`25`), added `get_ai_monthly_spend_summary()` (active staff) and `get_admin_ai_usage_summary(p_month)` (admin-only), and extended `log_activity` with `ai_budget_warning_80`, `ai_budget_paused_100`, `ai_budget_resumed`.

### Created
- [src/lib/ai/pricing.ts](file:///f:/GTS%20Management/src/lib/ai/pricing.ts) — model price table (`MODEL_PRICE_TABLE`), `resolveModelPricing`, `extractTokenUsageBreakdown`, and cache-aware `estimateAiCostUsd`.
- [src/features/ai-usage/types.ts](file:///f:/GTS%20Management/src/features/ai-usage/types.ts), [queries.ts](file:///f:/GTS%20Management/src/features/ai-usage/queries.ts), [actions.ts](file:///f:/GTS%20Management/src/features/ai-usage/actions.ts), [index.ts](file:///f:/GTS%20Management/src/features/ai-usage/index.ts)
- [src/features/ai-usage/components/ai-budget-banner.tsx](file:///f:/GTS%20Management/src/features/ai-usage/components/ai-budget-banner.tsx), [ai-usage-tables.tsx](file:///f:/GTS%20Management/src/features/ai-usage/components/ai-usage-tables.tsx), [ai-usage-view.tsx](file:///f:/GTS%20Management/src/features/ai-usage/components/ai-usage-view.tsx)
- [src/app/[locale]/(app)/config/ai-usage/page.tsx](file:///f:/GTS%20Management/src/app/[locale]/(app)/config/ai-usage/page.tsx)
- [tests/unit/ai-pricing-and-budget.test.ts](file:///f:/GTS%20Management/tests/unit/ai-pricing-and-budget.test.ts)
- [tests/rls/ai-budget-module13b.test.ts](file:///f:/GTS%20Management/tests/rls/ai-budget-module13b.test.ts)
- [tests/e2e/ai-usage-and-budget.spec.ts](file:///f:/GTS%20Management/tests/e2e/ai-usage-and-budget.spec.ts)

### Changed
- Dependencies: [package.json](file:///f:/GTS%20Management/package.json), [package-lock.json](file:///f:/GTS%20Management/package-lock.json) (`@ai-sdk/anthropic`).
- Env & docs: [.env.example](file:///f:/GTS%20Management/.env.example), [README.md](file:///f:/GTS%20Management/README.md) (Claude pricing table checked `2026-12-18`), [src/lib/supabase/database.types.ts](file:///f:/GTS%20Management/src/lib/supabase/database.types.ts).
- AI layer: [src/lib/ai/env.ts](file:///f:/GTS%20Management/src/lib/ai/env.ts), [capabilities.ts](file:///f:/GTS%20Management/src/lib/ai/capabilities.ts), [errors.ts](file:///f:/GTS%20Management/src/lib/ai/errors.ts), [fake-model.ts](file:///f:/GTS%20Management/src/lib/ai/fake-model.ts), [usage.ts](file:///f:/GTS%20Management/src/lib/ai/usage.ts), [structured.ts](file:///f:/GTS%20Management/src/lib/ai/structured.ts), [client.ts](file:///f:/GTS%20Management/src/lib/ai/client.ts), [sensitive-guard.ts](file:///f:/GTS%20Management/src/lib/ai/sensitive-guard.ts), [index.ts](file:///f:/GTS%20Management/src/lib/ai/index.ts).
- Config, Shell, Palette & Activity: [src/features/config/types.ts](file:///f:/GTS%20Management/src/features/config/types.ts), [queries.ts](file:///f:/GTS%20Management/src/features/config/queries.ts), [schemas.ts](file:///f:/GTS%20Management/src/features/config/schemas.ts), [matrix-actions.ts](file:///f:/GTS%20Management/src/features/config/matrix-actions.ts), [config-section-nav.tsx](file:///f:/GTS%20Management/src/features/config/components/config-section-nav.tsx), [settings-config-view.tsx](file:///f:/GTS%20Management/src/features/config/components/settings-config-view.tsx), [src/components/layout/sidebar-nav-list.tsx](file:///f:/GTS%20Management/src/components/layout/sidebar-nav-list.tsx), [src/app/[locale]/(app)/layout.tsx](file:///f:/GTS%20Management/src/app/[locale]/(app)/layout.tsx), [src/features/students/components/command-palette-helpers.tsx](file:///f:/GTS%20Management/src/features/students/components/command-palette-helpers.tsx), [src/features/activity/constants.ts](file:///f:/GTS%20Management/src/features/activity/constants.ts), [src/features/activity/format-activity.ts](file:///f:/GTS%20Management/src/features/activity/format-activity.ts).
- Translations & Tests: [messages/fr.json](file:///f:/GTS%20Management/messages/fr.json), [messages/en.json](file:///f:/GTS%20Management/messages/en.json), [messages/ar.json](file:///f:/GTS%20Management/messages/ar.json), [tests/unit/ai-foundation.test.ts](file:///f:/GTS%20Management/tests/unit/ai-foundation.test.ts), [tests/unit/ai-sensitive-guard.test.ts](file:///f:/GTS%20Management/tests/unit/ai-sensitive-guard.test.ts), [tests/rls/ai-usage-module13.test.ts](file:///f:/GTS%20Management/tests/rls/ai-usage-module13.test.ts).

## 3. Commands Run & Observed Results
- `npx supabase db push` + `npm run db:types`: exited `0`, remote migration applied and `database.types.ts` regenerated.
- `npm run lint` (`eslint --max-warnings 0`): passed (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): passed (`0` errors).
- `npm run test` (`vitest run`): passed — **40 test files passed (112 tests)** in `179.10s`, including unit, contrast, messages, placeholders, sensitive-guard, pricing/budget, and live Supabase RLS tests (`ai-usage-module13.test.ts`, `ai-budget-module13b.test.ts`).
- `npm run build` (`next build`): passed, including `/[locale]/config/ai-usage`.
- `npm run test:e2e` (`playwright test`, sequential `workers: 1`): passed — **14/14 specs passed** in `4.9m` (`tests/e2e/ai-usage-and-budget.spec.ts` passed in `16.4s`).
- Code & bundle checks:
  - `src/` files over 300 lines (excluding generated `database.types.ts`): `0`.
  - References to removed `GROQ_SUMMARY_MODEL` / `GROQ_CHAT_MODEL` across `src/`, `tests/`, `messages/`, `.env.example`, `README.md`: `0`.
  - Secret env variable names in `.next/static`: `0`.
  - `npx tsx scripts/cleanup-test-accounts.ts`: `5` permanent demo employees kept, `0` leftover E2E test accounts.

## 4. "Done when" Checklist
| Criterion | Status | Evidence |
| --- | --- | --- |
| Switching a model is one environment variable (`AI_FAST_MODEL`, `AI_STRONG_MODEL`, `GROQ_STT_MODEL`) | Done | `src/lib/ai/env.ts`, `tests/unit/ai-foundation.test.ts` |
| Empty `ANTHROPIC_API_KEY` runs normally and reports "not configured" | Done | `src/lib/ai/env.ts`, `AiUsageHeaderBar`, `tests/unit/ai-foundation.test.ts` |
| `GROQ_SUMMARY_MODEL` and `GROQ_CHAT_MODEL` removed everywhere; Groq kept for voice only | Done | Verified `OLD_GROQ_MATCHES=0` across source, tests, env, docs |
| Prompt caching (`cacheControl: { type: "ephemeral" }` on system first), structured output, tool use, PDF & image input | Done | `src/lib/ai/structured.ts`, `tests/unit/ai-foundation.test.ts` |
| Budget warning at 80% and pause at 100% with fake model + manual Resume | Done | `tests/unit/ai-pricing-and-budget.test.ts`, `tests/rls/ai-budget-module13b.test.ts`, `tests/e2e/ai-usage-and-budget.spec.ts` |
| Usage page (`/config/ai-usage`) shows cost KPI, daily chart, feature/model/user/off-topic tables, empty state | Done | `tests/e2e/ai-usage-and-budget.spec.ts` |
| Sensitive guard blocks financial docs and photos; RLS on `ai_usage` unchanged | Done | `tests/unit/ai-sensitive-guard.test.ts`, `tests/rls/ai-usage-module13.test.ts` |
| Lint (`0` warnings), typecheck, test, build, E2E sequential pass; no file > 300 lines | Done | All 5 checks passed above; `FILES_OVER_300=0` |

## 5. Skills Used
- **`ui-ux-pro-max`**: consulted `ux` and `chart` domains to structure `/config/ai-usage` using the existing `KpiCard` strip, `AreaChartCard` daily USD chart, budget progress bar, and compact responsive breakdown tables.
- **`verification-before-completion`**: executed lint, typecheck, full unit/RLS suite, production build, sequential E2E suite, line-count check, bundle scan, and test-account cleanup check before finalizing.

## 6. Decisions Taken & Differences from SPEC
- **AI SDK v6 `instructions` option**: AI SDK v6 (`standardizePrompt`) rejects `{ role: "system" }` inside `messages` (`AI_InvalidPromptError`). Updated `buildModelPromptMessages` in `src/lib/ai/structured.ts` to emit the system instruction with `providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } }` on `instructions`, which places the cached system block first on the provider request.
- **Official Anthropic pricing checked `2026-12-18`**: populated `MODEL_PRICE_TABLE` in `src/lib/ai/pricing.ts` and documented rates (including `claude-haiku-5-5` 100K long-prompt tier, 5m cache writes, and cache read discounts) in `README.md`.
- **Automatic pause enforcement on all budget overages**: once monthly spend reaches `100%` of `ai_monthly_budget_usd`, `AiBudgetBanner` shows the translated pause alert across staff pages (`fr`, `en`, `ar`) and only admins see the **"Reprendre" / "Resume"** dialog that raises `ai_monthly_budget_usd` above current spend and logs `ai_budget_resumed`.

## 7. Problems, Known Limits and Open Questions
- **Cost & token accounting source**: until Phase 2 AI user features (chat assistant, email/document summaries) go live in production, `cost_usd` estimates rely on AI SDK token breakdowns (`usage.inputTokenDetails`) against the static `MODEL_PRICE_TABLE` in `src/lib/ai/pricing.ts`; Anthropic's published rates should be reviewed periodically against `README.md`.
- **`ANTHROPIC_API_KEY` empty by default**: no live Anthropic API call runs in automated tests (`createFakeLanguageModel` and `FakeTranscriptionModel` run offline with zero network calls).

## 8. Manual Steps Required
- Set `ANTHROPIC_API_KEY` in `.env.local` (and production environment variables) along with `AI_FAST_MODEL=claude-haiku-5-5` and `AI_STRONG_MODEL=claude-sonnet-5-5` when ready to enable live Claude requests; remove legacy `GROQ_SUMMARY_MODEL` / `GROQ_CHAT_MODEL` from your local `.env.local` if still present.

## 9. How to Test It Yourself
1. Start the app (`npm run dev`), sign in as an **admin**, open `/fr/config/settings`, adjust **Budget mensuel IA (USD)**, and save.
2. Open **Configuration -> Consommation IA** (`/fr/config/ai-usage`) to inspect the KPI cards, budget meter, daily USD chart (`src/components/charts`), and breakdown tables (or browse an earlier month like `?month=2024-01` to see the empty state).
3. Switch between `fr`, `en`, and `ar` (RTL) and sign in as an employee to confirm `/config/ai-usage` returns access denied.
