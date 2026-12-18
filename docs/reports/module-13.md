# Module 13 Report — AI Foundation

## 1. Summary

Built the server-only AI foundation in `src/lib/ai/` using the Vercel AI SDK (`ai@7.1.14`) and the Groq provider (`@ai-sdk/groq@4.0.99`), with model names read exclusively from `GROQ_SUMMARY_MODEL`, `GROQ_CHAT_MODEL`, and `GROQ_STT_MODEL`. Added the `ai_usage` table with strict RLS (`admin` reads all, active `employee` reads only their own rows, nobody mutates directly) plus `record_ai_usage()` RPC and per-user daily quota enforcement backed by `app_settings` (`ai_daily_limit_per_user`, editable at `/config/settings`). Implemented a single Rule 22 sensitive-data guard (`assertSafeForAi`), `429` FIFO queueing + exponential backoff with jitter + localized busy messages (`fr`/`en`/`ar`), JSON mode + Zod validation fallback for structured outputs, and offline `MockLanguageModelV4` / `MockTranscriptionModelV4` test doubles. Also documented current Groq open-weight models and free-tier limits checked on 2026-12-18 in `README.md`.

*(Note: preceding this module in the same session, commit `6e4853d` `"feat: placeholders on every field"` added localized placeholders across every form control in the app along with `tests/unit/placeholders.test.ts`.)*

## 2. Files Created, Changed, or Deleted, and Migrations Added

### Migration Added
- `supabase/migrations/20261218120000_module13_ai_foundation.sql`: Creates `public.ai_usage` + `(user_id, created_at desc)` & `(created_at desc)` indexes, enables RLS (`ai_usage_select_staff`, no direct write policies), adds `public.record_ai_usage(...)` `security definer` RPC (`set search_path = ''`), and ensures `app_settings` key `ai_daily_limit_per_user` defaults to `50` (`ON CONFLICT DO NOTHING`).

### Files Created
- `src/lib/ai/errors.ts`: Typed error hierarchy (`AiFoundationError`, `AiNotConfiguredError`, `AiSensitiveDataError`, `AiRateLimitedError`, `AiDailyLimitError`).
- `src/lib/ai/env.ts`: Reads `GROQ_API_KEY`, `GROQ_SUMMARY_MODEL`, `GROQ_CHAT_MODEL`, `GROQ_STT_MODEL` and exposes `isAiConfigured`, `getAiModelId`, `getAiStatus`.
- `src/lib/ai/capabilities.ts`: Model capability catalog for Groq models (tool calling, `json_schema` structured outputs vs JSON mode, Whisper STT).
- `src/lib/ai/sensitive-guard.ts`: Single Rule 22 guard (`assertSafeForAi`, `filterSafeDocumentsForAi`) blocking `is_sensitive` / financial documents, `/fees/` paths, `isRestricted` emails, credentials fields, and active server secret values.
- `src/lib/ai/rate-limit.ts`: `429` error detection, `Retry-After` parsing, FIFO `AiWorkQueue`, and `runQueuedWithBackoff` exponential backoff + jitter (with AI SDK internal `maxRetries: 0` so retries never multiply).
- `src/lib/ai/usage.ts`: Tunis-midnight (`Africa/Tunis`) quota window, `getAiDailyLimit`, `checkDailyAiQuota`, and `recordAiUsage`.
- `src/lib/ai/fake-model.ts`: `createFakeLanguageModel` and `createFakeTranscriptionModel` built on `ai/test` (`MockLanguageModelV4`, `MockTranscriptionModelV4`).
- `src/lib/ai/structured.ts`: `executeStructuredCall` using `Output.object` when supported and falling back cleanly to Groq JSON mode (`structuredOutputs: false`) + Zod validation.
- `src/lib/ai/client.ts`: Public entrypoints `generateAiText`, `generateAiStructured`, and `transcribeAiAudio`.
- `src/lib/ai/index.ts`: Barrel exporting the public AI foundation API.
- `tests/unit/ai-foundation.test.ts`: Unit tests for env config, empty `GROQ_API_KEY` graceful `notConfigured`, fake models, tool calling, structured output + JSON fallback, STT, `429` backoff/queueing, and localized rate-limit messages.
- `tests/unit/ai-sensitive-guard.test.ts`: Unit tests verifying Rule 22 blocks financial documents, fee paths, restricted emails, credentials, and server secrets before any model call.
- `tests/rls/ai-usage-module13.test.ts`: Live Supabase RLS tests covering `ai_usage` SELECT scoping, non-editable policies, `record_ai_usage` RPC, and `ai_daily_limit_per_user` quota enforcement.
- `docs/reports/module-13.md`: This report.

### Files Modified
- `package.json`, `package-lock.json`: Added `ai` (`^7.1.14`) and `@ai-sdk/groq` (`^4.0.99`).
- `src/lib/supabase/database.types.ts`: Regenerated via `npm run db:types` to include `ai_usage` and `record_ai_usage`.
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`: Added `ai.status` and `ai.errors` translations (`notConfigured`, `rateLimited`, `dailyLimitReached`, `sensitiveDataBlocked`, `invalidModelOutput`, `unavailable`).
- `README.md`: Updated env table and added verified Groq models & free-tier limits table (checked `2026-12-18`), plus Roadmap row for Module 13.

### Files Deleted
- `src/lib/ai/.gitkeep` (replaced by `src/lib/ai/` modules).

*(No code file in `src/` exceeds 250 lines; max in `src/lib/ai/` is `client.ts` at 194 lines.)*

## 3. Commands Run

- `npx supabase db push --remote --yes`: Applied `20261218120000_module13_ai_foundation.sql` cleanly (`Finished supabase db push`).
- `npm run db:types`: Regenerated `src/lib/supabase/database.types.ts`.
- `npm run lint`: Passed (`eslint --max-warnings 0`, 0 errors, 0 warnings).
- `npm run typecheck`: Passed (`next typegen && tsc --noEmit`, 0 errors).
- `npm run test`: Passed (`32` test files, `95/95` tests passed, `147.88s`, zero network/key needed for AI unit tests; live RLS passed against cloud DB).
- `npm run build`: Passed (`next build` compiled cleanly and generated all routes).
- Secret scan on `.next/static`: `CLEAN: no server AI/secret identifiers in .next/static`.
- `npm run test:e2e`: Passed sequentially (`11/11` passed in `4.0m` with `workers: 1`).
- `node scripts/cleanup-test-accounts.ts`: Confirmed 0 temporary E2E accounts left (`5` permanent demo employees kept).

## 4. "Done When" Checklist

| Criterion | Status | Evidence |
|---|---|---|
| Changing a model is one environment variable | Done | `src/lib/ai/env.ts` reads `GROQ_SUMMARY_MODEL`, `GROQ_CHAT_MODEL`, `GROQ_STT_MODEL`; tested in `tests/unit/ai-foundation.test.ts` |
| Tests pass without a Groq key | Done | `tests/unit/ai-foundation.test.ts`, `tests/unit/ai-sensitive-guard.test.ts`, and quota call in `tests/rls/ai-usage-module13.test.ts` pass with `.env.local` `GROQ_API_KEY` empty |
| Sensitive-data guard is tested (Rule 22) | Done | `src/lib/ai/sensitive-guard.ts` + `tests/unit/ai-sensitive-guard.test.ts` verify `spyModel.doGenerateCalls` stays 0 |
| `ai_usage` RLS + per-user daily limits in `app_settings` | Done | `supabase/migrations/20261218120000_module13_ai_foundation.sql` + `tests/rls/ai-usage-module13.test.ts` (`2/2` passed); editable in `/config/settings` (`#setting-ai-limit`) |
| Groq models & free-tier limits checked and documented in README | Done | `README.md` table with date checked `2026-12-18` |
| `lint` (0 warnings), `typecheck`, `test`, `build`, `test:e2e` pass; no file > 300 lines | Done | All 5 scripts passed with 0 errors/warnings; max `src/lib/ai/*.ts` is `client.ts` (194 lines) |

## 5. Skills Used

- `ui-ux-pro-max` (`python .agents/skills/ui-ux-pro-max/scripts/search.py "input placeholder label accessibility" --domain ux`): Used for the preceding `"feat: placeholders on every field"` commit to confirm labels stay visible beside sample placeholders. Module 13 itself introduced no UI changes (`no user feature yet`).

## 6. Differences from SPEC and Decisions Taken Alone

- Disabled AI SDK's built-in `maxRetries` (`maxRetries: 0`) inside `generateText` and `transcribe` calls so `runQueuedWithBackoff` controls all `429` retry delays, jitter, and queueing without multiplying retries (`3 * 4`).
- Created a `security definer` SQL RPC `public.record_ai_usage(...)` rather than calling `createAdminClient()` for user-triggered requests, ensuring usage rows derive `user_id` strictly from `auth.uid()` while direct table writes remain blocked to all roles. `createAdminClient()` is reserved for background jobs (`userId = null`).
- Official Groq docs checked on `2026-12-18` confirm `llama-3.3-70b-versatile` and `llama-3.1-8b-instant` are deprecated/retired on self-serve free tier; recommended defaults in `README.md` use `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, and `whisper-large-v3-turbo`.
- During E2E testing on the remote cloud DB, tightened two race-prone Playwright assertions (`applications-and-fees.spec.ts` checking `Candidatures (1)` tab instead of duplicate suggested-university link text, and `visa-and-scholarships.spec.ts` checking checklist hydration `0/4` before `setInputFiles`).

## 7. Problems, Known Limits, and Open Questions

- Rate-limit queuing (`defaultAiWorkQueue`) is in-memory per Node/serverless instance (`src/lib/ai/rate-limit.ts`), which protects concurrent calls within a single request/batch run cleanly; cross-instance distributed throttling on Vercel multi-region invocations is out of scope for free-tier Phase 2.
- Live Groq API responses were not exercised directly because `GROQ_API_KEY` in `.env.local` is intentionally empty; live model compatibility with JSON mode vs `json_schema` will be validated once you add a key in `.env.local`.

## 8. Manual Steps Required

1. Create a Groq API key at `https://console.groq.com`, and enable **Zero Data Retention** in Groq Console → Data Controls before sending production data.
2. Add your values to `.env.local` (never commit):
   ```ini
   GROQ_API_KEY=gsk_...
   GROQ_SUMMARY_MODEL=openai/gpt-oss-20b
   GROQ_CHAT_MODEL=openai/gpt-oss-120b
   GROQ_STT_MODEL=whisper-large-v3-turbo
   ```
3. Check your org's live quotas under **Groq Console → Settings → Limits**.

## 9. How to Test It Yourself

- Leave `GROQ_API_KEY` empty and run:
  ```powershell
  npm run test
  npm run lint
  npm run typecheck
  npm run build
  ```
- Inspect `/fr/config/settings` to confirm the daily AI limit per user (`#setting-ai-limit`) saves cleanly to `app_settings`.
- Inspect **Supabase Dashboard → Database → Tables → `ai_usage`** and its RLS policies (`ai_usage_select_staff`, no INSERT/UPDATE/DELETE policies).
