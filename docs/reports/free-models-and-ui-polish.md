# Report — Free OpenRouter Model Benchmark, Impeccable Critique & ChatGPT/Claude UI Polish

Date: 2026-12-26

## 1. Summary
- Benchmarked 9 free OpenRouter text/tool models across 8 agency AI tasks (email acceptance structured output, prompt-injection resistance, tricky in-scope and off-topic scope guard, read-only tool calling, university catalog extraction with verbatim quote & anti-hallucination checks, FR→AR catalog translation keeping verbatim facts, and French follow-up email drafting), using synthetic/demo data only.
- Captured 35 before-screenshots across FR light, dark mode, Arabic RTL, and 390 px mobile, ran an `impeccable` + `ui-ux-pro-max` critique, redesigned `/assistant` and `AssistantSideDrawer` in a clean ChatGPT/Claude layout, separated multi-section forms (`/students/new`, `/students/[id]/edit`, `/config/settings`) into clear numbered/grouped step cards, and fixed visual/UX defects discovered in the renders.

## 2. Free Provider & Model Benchmark Results
- **Current free provider:** OpenRouter (`ANTHROPIC_BASE_URL=https://openrouter.ai/api/v1`). No secret values were printed or committed.
- **Top performers:**
  1. **`liquid/lfm-3-1.7b:free`** — **8 / 8 (100%)**, avg **5,096 ms** (native structured output + tool calling). Also passed Round-2 `T1` (`5,303 ms`) right before the account's daily free-tier cap (`50` requests/day on `< $10` credit accounts, reset `00:00 UTC`) was reached.
  2. **`openrouter/free`** — **7 / 8 (88%)**, avg **6,758 ms** (automatic router across healthy free models).
  3. **`particle-ai/particle-1:free`** — **4 / 8** (`4/4` before upstream `429`), avg **3,694 ms**.
  4. **`prime-intellect/intellect-4:free`** — **3 / 8** (`3/3` before upstream `429`), avg **3,306 ms**.
  5. **`nvidia/nemotron-3.5-super-vl:free`** — **3 / 8**, avg **8,649 ms**.
  6. **`recursive/flint-v1.1:free`** — **3 / 8**, avg **7,492 ms** (40 s timeouts on larger JSON schemas).
  7. **`z-ai/glm-5.3:free`** *(currently set in `.env.local`)* — **0 / 8** (`8/8` HTTP `429`).
  8. **`google/gemma-4-31b-it:free`** — **0 / 8** (`8/8` HTTP `429`).
  9. **`nvidia/nemotron-3-ultra-550b-a55b:free`** — **0 / 8** (upstream `404` + `429`).
- **Recommended free pairing in `.env.local` (no paid program required):**
  - `AI_FAST_MODEL=liquid/lfm-3-1.7b:free`
  - `AI_STRONG_MODEL=openrouter/free` (or `liquid/lfm-3-1.7b:free`)

## 3. Files Created or Changed
- **Assistant ChatGPT/Claude redesign:**
  - `src/app/[locale]/(app)/assistant/page.tsx` — full-height edge-to-edge workspace layout.
  - `src/app/globals.css` — full-viewport `.gts-chat-shell` and `.gts-chat-composer:focus-within` elevation.
  - `src/features/assistant/components/assistant-chat-panel.tsx` — collapsible desktop history rail + controlled pins toggle.
  - `src/features/assistant/components/assistant-chat-sections.tsx` — centered `max-w-3xl` reading column, serene greeting with 2×2 icon suggestion cards, single minimal top bar.
  - `src/features/assistant/components/chat-composer-bar.tsx` *(new)* — unified floating `rounded-2xl` auto-growing capsule composer with inline voice dictation, compact memory ring meter, retry, and circular send/stop button.
  - `src/features/assistant/components/chat-message-item.tsx` — borderless editorial assistant prose with subtle sparkle avatar, soft pill user messages, hover/focus action row.
  - `src/features/assistant/components/chat-thread-sidebar.tsx` — recency-grouped conversations (`Today`, `Last 7 days`, `Older`) and hover/focus rename & delete controls.
  - `src/features/assistant/components/context-ring-meter.tsx`, `pinned-facts-block.tsx`, `voice-input-button.tsx` — compact inline variants keeping all accessible labels.
- **App-wide critique fixes & step separation:**
  - `src/app/[locale]/(app)/layout.tsx` & `src/components/layout/sidebar-nav-list.tsx` — fixed `E-mails` nesting under `E-mails à vérifier` (instead of `Assistant IA`) and grouped navigation into 4 labeled sections.
  - `src/features/students/components/student-form-view.tsx` — split the 14-field form into 4 numbered step cards (`1. Identité & photo`, `2. Coordonnées`, `3. Passeport`, `4. Dossier & affectation`).
  - `src/features/config/components/settings-config-view.tsx` — split the 11 settings into 4 grouped 2-column section cards.
  - `src/features/config/components/config-section-nav.tsx` — added missing `Modèles de réponse` tab.
  - `src/features/config/components/system-health-view.tsx` — removed duplicate `"Jamais"` badge/text on `Dernière synchronisation`.
  - `src/features/ai-usage/components/ai-usage-view.tsx` — labeled `Rapide` vs `Avancé` model badges.
  - `src/features/dashboard/components/admin-dashboard-view.tsx`, `dashboard-kpi-strip.tsx`, `dashboard-finance-section.tsx` — moved `À traiter` right below KPIs and fixed missing `bg-info-bg` / `bg-success-bg` / `bg-warning-bg` KPI icon tokens.
  - `src/features/statistics/components/tab-overview.tsx`, `tab-applications.tsx`, `tab-documents.tsx` — fixed KPI icon tokens.
  - `src/components/charts/bar-chart.tsx` & `funnel-chart.tsx` — fixed colliding horizontal Y-axis labels and `>100%` (`700%`) non-monotonic funnel badge.
  - `src/components/ui/avatar.tsx` — stripped `[...]` tags when computing initials (`NI` instead of `N[`) and rendered a `User` icon on empty placeholders instead of `?`.
  - `src/features/students/components/students-table-columns.tsx`, `registrations-month-view.tsx`, `src/features/staff/components/staff-actions-cell.tsx`, `src/features/emails/components/daily-digest-view.tsx` — compact inline row actions, aligned Arabic subtitle, baseline-aligned month arrows, wider category filter.
  - `messages/fr.json`, `messages/en.json`, `messages/ar.json` — key-by-key parity for new section titles, distinct `/emails` heading, and French `notConfiguredNotice`.

- **Dense Student Detail Review (`Candidature (Dossier)`, `Visa`, `Bourses`, `Candidatures` packed full of data):**
  - `src/features/students/components/student-detail-view.tsx` & `student-detail-sections.tsx` — switched 2-column tabs from `xl:grid-cols-3` (`269px` inner aside width at `1280px`) to `xl:grid-cols-12` (`xl:col-span-7` + `xl:col-span-5`, widening the right column to `396px` so long emails fit on one line without breaking mid-domain), added `wrap-anywhere` long-token resilience, and moved `StudentHeaderCard` side-by-side layout to `2xl:flex-row` with a clean action footer below `2xl` so `Supprimer définitivement` and badges never clip at `1280px` or `390px`.
  - `src/features/credentials/components/application-email-card.tsx` — replaced `truncate` with `wrap-anywhere` so full application emails remain readable.
  - `src/features/emails/components/student-tasks-card.tsx` & `src/features/assistant/components/student-notes-card.tsx` — replaced raw browser `type="date"` (`mm/dd/yyyy`) inputs with localized `DatePicker`, and highlighted overdue open tasks in `text-danger-fg`.
  - `src/features/documents/components/document-checklist.tsx`, `checklist-sections.tsx`, `document-row.tsx` — removed the wasteful `68px` (`sm:ps-17`) blank row indent, added workflow step breakdown pills (`Manquants`, `Rejetés`, `À traduire`, `À vérifier`, `Validés`), styled rejection reasons as semantic danger callouts, added a 1-click `Masquer (N)` / `Afficher (N)` toggle on `Validés` groups (`>= 2` items, expanded by default), added a `Candidature directe — sans liste de pièces dédiée` top `StatusBand` for 0-document files, and hid `+ Ajouter une année` on secondary files that contain no yearly document types.
  - `src/features/visa-scholarships/components/student-visa-tab.tsx` & `create-visa-file-dialog.tsx` — added a direct `Formulaires PDF` (`/students/[id]/forms`) shortcut on the Visa tab header, added a quick-jump overview pill bar when 2+ visa files exist, and added an `Aperçu du dossier visa` preview card inside `CreateVisaFileDialog`.
  - `src/features/visa-scholarships/components/student-scholarships-tab.tsx` & `add-scholarship-file-dialog.tsx` — added a quick-jump overview pill bar when 2+ scholarships exist, redesigned `Date limite` and `Montant` into a 2-column tinted callout grid with `Calendar` / `Banknote` icons and 1-click `Voir tout` / `Réduire` progressive disclosure for long catalog paragraphs, removed the duplicate `[MESRS] MESRS...` option prefix, and upgraded `ChosenScholarshipSummary` with provider + required document count badges.
  - `src/features/applications/components/student-applications-tab.tsx`, `application-panel.tsx`, `new-application-dialog.tsx` — turned application status counts into 1-click interactive filter pills (`Toutes`, `En préparation`, `Soumise`, `Acceptée`, `Refusée`, `Retirée`), styled platform names as subtle pills, removed repeated `"Candidature générale (sans filière précise)"` noise when no program is set, and grouped `NewApplicationDialog` into 3 numbered step cards (`1. Destination et établissement`, `2. Formation, plateforme et frais`, `3. Pièces transmises et note`) above a pinned non-bleeding footer.
  - `src/features/applications/queries.ts` & `queries-suggested.ts` — fixed two real data bugs uncovered by dense testing: deduplicated leaked `_(17\d{11})` test `document_types` from `documentOptions` (which previously rendered duplicate `CV` checkboxes) and excluded already-applied universities (plus leftover `Inline E2E Univ` test rows) from `Universités suggérées`.
  - `messages/fr.json`, `messages/en.json`, `messages/ar.json` — symmetric FR/EN/AR keys for all new labels, pills, and step headers.

## 4. Verification Commands Run
- `npm run lint` (`eslint --max-warnings 0`): **passed** (0 errors, 0 warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (0 errors).
- `npm run test` (`vitest run`): **passed** (`89` test files, `263 / 263` tests).
- `impeccable detect --json --changed`: **passed** (`[]`, 0 findings).
- `npm run build` (`next build`): **passed** (111 static/dynamic routes).
- `npx playwright test` (14 E2E specs total across assistant, voice, dark mode, dashboard, student form, config, staff, applications & fees, documents checklist, student notes, credentials, student management, and visa & scholarships): **passed** (`14 / 14`; `visa-and-scholarships.spec.ts` timed out once on dev-server cold route compile in a 6-spec batch and passed cleanly in `29.0s` on re-run).
- `npx tsx scripts/cleanup-test-accounts.ts --confirm`: **passed** (only the 5 permanent demo employees remain).
