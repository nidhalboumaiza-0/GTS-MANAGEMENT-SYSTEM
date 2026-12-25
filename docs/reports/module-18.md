# Module 18 Report — Review Fixes (Parts A, B, C) & Voice Input (Part D)

## 1. Summary
Four separate commits pushed on `master` (from `b14c905`):
1. **Part A (`0e6e190`)**: `fix: visa form preview blob, question labels, answer editor, app picker and preset safety` — switched PDF preview from `data:` (CSP-blocked) to `Blob` URL (`blob:` allowed) + `"Open in a new tab"`, added full printed `questionLabel`s, removed doubled numbers, sorted paper order, added collapsible `"Réponses données (n)"` editor, preselected only a single `accepted` application, enforced verified preset filling in `fill-service.ts`, replaced updated templates & remounted editor, added `"Use the verified mapping"` confirm dialog, and added `identity.lives_abroad` Q20 + Cerfa hand-only checklist.
2. **Part B (`782dcb1`)**: `fix: chat memory IBAN mod-97, passport/password redaction and Claude temperature capability` — uppercase-only mod-97 country-length IBAN check (preserving `Campus France TN2612345 pour Nour Demo Ben Ali` and `dossier TN2612345 refusé le 12/03/2027`), fixed `n° de passeport` / `son passeport est le` / `mot de passe est` redaction, and gated `temperature` behind `ModelCapabilitiesInfo.supportsTemperature` (false for Claude & Whisper).
3. **Part C (`d5bee32`)**: `fix: strict translation guard, draft country/fee/docs/programs, quote check, domain filters and email prefill` — strict bidirectional translation guard (full number multisets, Arabic digits, thousands/currency normalization, written FR/EN/AR/Tunisian dates, uppercase-only test tokens, exact document count), new university starts with blank country unless `?country=`, draft shows & saves country/fee/documents/programs, verbatim quote check (`"Phrase non trouvée dans le texte, à vérifier"`), non-school/personal-TLD/subdomain domain filters, `?fromEmail=` prefill without auto AI call, and duplicate warning placed beside Save with focus.
4. **Part D (`b829bfb`)**: `Module 18: voice input, transcribe API, Groq Whisper cost tracking and Tunisian test script` — `Permissions-Policy: microphone=(self)`, `VoiceInputButton` + `useVoiceRecorder` (states, 60s auto-stop, `Escape` cancels without closing drawer, track release, cursor insertion never auto-sent, language selector in `localStorage`, disabled with reason without `GROQ_API_KEY`), `POST /api/transcribe` (active staff, same origin, 3 MB, magic-byte check, 60s max, `no-store`, zero persistence), real Groq Whisper cost tracking (`$0.04/hr` turbo, `$0.111/hr` large-v3, 10s minimum) + independent daily limit, README updated (checked `2026-12-25`), and `docs/voice-test.md`.

## 2. Commands Run (Real Results)
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings)
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors)
- `npm run test` (`vitest run`): **passed — 82/82 files, 234/234 tests** (after updating `module17-chat-behavior.test.ts` B12 assertion to include `voice_transcribe` in the general daily counter exclusion list)
- `npm run build` (`next build`): **passed** (108/108 routes including `/api/transcribe`)
- `npx playwright test --workers=1`: **passed — 30/30 specs in one run (9.1m)**, including `module-16c-pdf-forms.spec.ts` (34.2s, zero CSP errors, `blob:` frame src, `"Ouvrir dans un nouvel onglet"` visible) and `module-18-voice.spec.ts` (5.3s)
- `npx tsx scripts/cleanup-test-accounts.ts`: **passed** (only the 5 permanent demo employees remain)

## 3. Honest Checklist (A1 to D12)
### Part A — Visa Form Screen (`0e6e190`)
- [x] **A1**: Preview uses `Blob` + `URL.createObjectURL` (revoked on change/unmount), tall `h-160` frame, `"Ouvrir dans un nouvel onglet"` link, `data:` NOT added to CSP. Proven by `tests/e2e/module-16c-pdf-forms.spec.ts` (zero CSP console errors, `frameSrc.startsWith("blob:")`).
- [x] **A2**: `questionLabel` added for `Q8`, `Q9`, `Q12`, `Q23`, `Q27`, `Q29b`, `Q30a`, `Q31a`, `Q32a`; doubled numbers stripped (`formatMissingQuestionTitle`); paper order sorting (`Q8` < `Q9` < `Q20`); never shows an option as title. Proven by `tests/unit/module17b-cerfa-preset.test.ts`.
- [x] **A3**: Collapsible `"Réponses données (n)"` editor (`given-answers-section.tsx`) lets staff edit or remove answers and re-preview without losing state across template/application changes.
- [x] **A4**: `pickDefaultApplicationId` preselects ONLY a single `accepted` application, shows status next to each option, warns when none selected. Proven by `tests/unit/part-a-visa-form-screen.test.ts`.
- [x] **A5**: `fill-service.ts` always fills unedited verified presets with preset coordinates even if RLS blocked updating an older row; `upload/route.ts` sets `presetReplaced: Boolean(updated)` and `dbUpdateBlocked: !updated`.
- [x] **A6**: `student-forms-workspace.tsx` replaces matching template (`prev.map`) and remounts `PdfMappingEditor` via mapping-aware `key`.
- [x] **A7**: `"Utiliser le mappage vérifié"` button with `ConfirmDialog` (`applyVerifiedPresetAction` in `preset-actions.ts`) and owner/admin notice when `!canReplacePreset`.
- [x] **A8**: `identity.lives_abroad` OUI/NON virtual question asks `Q20a/b/c` when `OUI`, skips when `NON`; `CERFA_HAND_ONLY_ITEMS` always lists photo, signature, Q28, Q20. Proven by `tests/unit/module17b-cerfa-preset.test.ts`.
- **A9** (partial): Unit tests (`module17b-cerfa-preset.test.ts`, `part-a-visa-form-screen.test.ts`) and E2E (`module-16c-pdf-forms.spec.ts` CSP + blob preview) passed. **NOT TESTED** in browser: multi-user E2E creating another employee's old mapping and editing/re-previewing a wrong answer in a live Cerfa session.

### Part B — Chat Memory (`782dcb1`)
- [x] **B1**: Uppercase-only IBAN check with country lengths + ISO 7064 mod-97 preserves `Campus France TN2612345 pour Nour Demo Ben Ali`, `dossier TN2612345 refusé le 12/03/2027`, and `réf AB12 3456 7890 12` while still redacting valid TN/FR IBANs. Proven by `tests/unit/module17-part-a-fixes.test.ts`.
- [x] **B2**: Redacts `n° de passeport 12345678`, `son passeport est le 12345678`, `mot de passe est Abc12345`; keeps `mot de passe oublié` and `passport valid until 2031`. Proven by `tests/unit/module17-part-a-fixes.test.ts`.
- [x] **B3**: All exact sentences + compaction batch test added to `tests/unit/module17-part-a-fixes.test.ts`.
- [x] **B4**: `supportsTemperature` added to `src/lib/ai/capabilities.ts` (`false` for Claude & Whisper); gated in `client.ts` and `structured.ts` (zero remaining ungated `temperature` references in `src/`).

### Part C — University Help (`d5bee32`)
- [x] **C1**: Strict bidirectional `translation-guard.ts` rejects wrong written dates (`11 December 2026` → `21 décembre 2026`), `€100` → `900 €`, `100 euros` → `200 euros`, `IELTS 6.5` → `5.5`, `12/20` → `10/20`, `100 EUR` → `1100 EUR`, Tunisian Arabic dates (`جانفي`/`فيفري`), and missing documents; accepts `1,500 USD` → `1 500 USD`, `1500 EUR` → `1 500 €`, and lowercase `act`. Proven by `tests/unit/part-c-catalog-ai.test.ts` & `module17b-catalog-ai.test.ts`.
- [x] **C2**: New university starts with blank country unless `?country=`; country shown in draft review list (auto-applied only if empty & quote verified, else old vs new).
- **C3** (partial at `d5bee32`, fixed in `593d016`): Extracted fee (`default_fee_amount`, `fee_currency`), required documents, and programs were wired to Save, **but** currency words (`euros`/`€`) failed save, documents were hardcoded to `master`, programs lost `level_id`, unverified programs were still saved, and duplicates were inserted on re-extract. **Fixed in `593d016`** (`A7` & `A8`: ISO normalization, checkboxes, `quoteVerified` default unticked, level-aware docs & programs, dedupe, visible fee in `Fiche établissement`, error reporting).
- [x] **C4**: `isQuoteInSourceText` checks quotes verbatim (ignoring whitespace/case); unverified quotes display `"Phrase non trouvée dans le texte, à vérifier"` and are never auto-applied; identical old/new values are not duplicated. Proven by `tests/unit/part-c-catalog-ai.test.ts`.
- [x] **C5**: Blocks `campusfrance.org`, `vfsglobal.com`, `tlscontact.com`, `almaviva`, `diplomatie.gouv.fr`, `facebookmail.com`, `accounts.google.com`, `linkedin.com`, personal providers on any TLD (`yahoo.it`, `hotmail.fr`, `outlook.fr`, `live.de`, `gmx.at`), subdomains of known domains (`international.unipi.it`), linked universities, and non-school AI categories. Proven by `tests/unit/part-c-catalog-ai.test.ts`.
- [x] **C6**: `src/app/[locale]/(app)/universities/new/page.tsx` loads `?fromEmail=` with caller session (never restricted), prefills paste box + sender hint without auto-calling AI.
- [x] **C7**: `DuplicateWarningBanner` moved beside the Save button and focused automatically (`bannerRef`).
- **C8** (partial): Unit tests with fake/pure helpers (`part-c-catalog-ai.test.ts`, `module17b-catalog-ai.test.ts`) and UI E2E (`module-17b-catalog-ai.spec.ts`) passed. **NOT TESTED**: live E2E click on `"Extraire un brouillon"` saving an AI-extracted row (no official `ANTHROPIC_API_KEY` configured in test env).

### Part D — Module 18 Voice Input (`b829bfb`)
- [x] **D1**: `next.config.ts` changed `microphone=()` → `microphone=(self)`.
- [x] **D2**: `VoiceInputButton` shown on `/assistant` and `AssistantSideDrawer` with icon + text for every state, 60s timer/auto-stop, level meter (`motion-reduce:hidden`), `Escape` cancels recording without closing drawer.
- **D3** (partial at `b829bfb`, fixed in `593d016`): `MediaRecorder.isTypeSupported` prefers `audio/webm;codecs=opus` → `audio/webm` → `audio/mp4`; **however**, closing the panel during recording or while permission was pending could leave tracks open or trigger an upload because `cancelled = true` was set after stopping tracks and `getUserMedia` did not re-check unmount. **Fixed in `593d016`** (`A1` & `A2`, proven by `tests/e2e/module-19-part-a-voice.spec.ts`).
- [x] **D4**: Specific translated messages in FR/EN/AR for permission denied (how to re-allow), no mic, mic in use, empty audio, too long, too large, unsupported format, network error, not configured, daily limit, budget paused.
- [x] **D5**: `POST /api/transcribe` — active staff only, same origin, single file <= 3 MB, magic-byte validation (`webm`/`mp4`/`ogg`/`wav`/`flac`), <= 60s, calls `transcribeAiAudio`, never writes audio/text anywhere, `Cache-Control: no-store`.
- [x] **D6**: `README.md` updated with Groq STT docs checked **2026-12-25** (`whisper-large-v3-turbo` `$0.04/hr`, `whisper-large-v3` `$0.111/hr`, 10s minimum, formats, data retention & ZDR).
- [x] **D7**: `estimateSttCostUsd` charges real duration (10s minimum) to `ai_usage` and `$10` monthly budget; independent daily limit `ai_voice_daily_limit_per_user` (default 40/day). Proven by `tests/unit/module18-voice-transcribe.test.ts`.
- **D8** (partial at `b829bfb`, fixed in `593d016`): Transcript inserted at cursor (`insertAtCursor`), never auto-sends, shows verify note; **however**, text typed during recording or transcription was overwritten because `onTranscript` closed over stale `input`. **Fixed in `593d016`** (`A3`: `inputRef` + `onChange`, proven by `tests/e2e/module-19-part-a-voice.spec.ts`).
- [x] **D9**: Language picker (`auto`, `fr`, `ar`, `en`) persisted in `localStorage` (`gts_voice_lang`); student list never sent to Groq.
- [x] **D10**: Without `GROQ_API_KEY`, button stays visible and disabled with `"Voix non configurée"` / `"Voice not configured"` / `"الصوت غير مُعدّ"`. Visually verified in `docs/reports/module-18/voice-*.png`.
- **D11** (partial): Unit tests (`module18-voice-transcribe.test.ts`: magic bytes, cost, fake model, empty text, missing key, daily limit) and E2E (`module-18-voice.spec.ts` with fake mic flags: UI, zero auto-sent messages) passed. **NOT TESTED** in browser: clicking Record → Stop with a mocked `/api/transcribe` response returning text into the box and testing `permission_denied` in E2E (because `GROQ_API_KEY` is unset so the button is disabled in test env).
- **D12**: `docs/voice-test.md` written with 10 Tunisian dialect + French demo sentences and empty results table. Accuracy, iPhone Safari, and Android Chrome: **`NOT TESTED`**.

## 4. Screenshots (Visually Inspected)
- `docs/reports/module-18/voice-fr-desktop.png` — FR desktop light, `"Automatique"` selector + disabled `"Voix non configurée"` cleanly placed above composer.
- `docs/reports/module-18/voice-dark-desktop.png` — FR desktop dark (captured mid-150ms theme fade; layout clean).
- `docs/reports/module-18/voice-ar-mobile.png` — AR RTL 390 px dark mobile, `"تلقائي"` + `"الصوت غير مُعدّ"` + `"إرسال"` crisp and aligned.

## 5. Manual Steps Required
- Set `GROQ_API_KEY` (and `GROQ_STT_MODEL=whisper-large-v3-turbo`) in `.env.local` to enable live voice dictation, then complete `docs/voice-test.md` on iPhone Safari and Android Chrome.
- Set an official `ANTHROPIC_API_KEY` (without third-party `ANTHROPIC_BASE_URL`) to test live AI extraction/translation and real 62-question eval.
