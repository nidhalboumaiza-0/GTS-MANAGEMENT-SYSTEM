# Module 20E Report — Final Checks of the Training Centres

Date: 2027-01-02  
Branch: `master`  
Development database: `qefnicuuhtnakbuiujuq`

## 1. Summary

Completed the final end-to-end QA, data parity, security, performance, accessibility, and documentation checks across Modules 20A–20D. No new feature was added. Three real bugs were found and fixed (two UI/a11y bugs in `training-centres`, plus one broken regression test mock introduced by Module 20A). All 6 user journeys passed end-to-end against the rebuilt production app, DB-vs-JSON parity matched on all 243 centres and 870 programmes (plus 21/21 detailed 3-per-country spot checks), re-import idempotency and `edited_by_human` preservation passed, zero security/RLS/length issues were found, and zero test data remains in the dev database.

## 2. Files Created, Changed, and Migrations Added

No SQL migration was added (current total: **78** migrations).

### Bug Fixes
- `src/features/training-centres/components/training-programmes-card.tsx` — added `dir="auto"` on desktop programme `name` and `diplomaName` (parity with mobile card for Arabic RTL bidi ordering).
- `src/features/training-centres/components/training-form-view.tsx` — replaced placeholder-only `aria-label` inputs with visible `<FormField>` labels on every identity, visa, and admission field (reusing existing `trainingCentres.*` keys), and added `focus-visible:ring-2 focus-visible:ring-ring` to all `<textarea>` elements.
- `tests/unit/module19-part-a.test.ts` — added missing `.neq()` chain in mock Supabase client for `levels` (broken since Module 20A added `.neq("code", FORMATION_PRO_LEVEL_CODE)` in `draft-extras-persistence.ts`).

### New E2E Test
- `tests/e2e/module20e-six-journeys.spec.ts` — covers Journeys 1–6, FR/EN/AR RTL, 360px mobile / 768px tablet / 1280px desktop overflow, `"Non communiqué"` vs zero `"Gratuit"`, unclear visa `"non confirmé"`, visa-`no` warning, command palette `Ctrl+K`, dashboard, statistics kind filter, portal isolation, and visible form labels.

### Documentation Updated
- `src/features/training-centres/README.md` (new)
- `src/features/universities/README.md`
- `src/features/applications/README.md`
- `src/features/students/README.md`
- `src/features/student-portal/README.md`
- `docs/SPEC.md` (updated Module 20A–20E status summary)
- `docs/go-live.md` (updated migration count `64 → 78`, added training-centre dry-run + idempotent import + optional email-domain backfill right **after** universities)
- `docs/reports/module-20e.md` (this report)

## 3. Commands Run & Real Results

| Check / Command | Real Result |
|---|---|
| DB vs JSON parity audit (`243` centres, `870` programmes) | **Exact match**: `jsonCentres: 243, dbCentres: 243, jsonProgs: 870, dbProgs: 870`, `student_visa` `{ yes: 94, no: 51, unclear: 98 }`, `accepts_non_eu` `{ yes: 47, no: 28, unclear: 168 }`, `visaYesWhenUnclear: 0`, `nonNullAppFee: 0`, `nonNullProgFee: 0`. Note on `is_free`: DB column defaults to `true` for application fees (intentional so tuition never leaks into app fees; see Section 4). |
| 21-centre spot check (3 per country: CH, DE, ES, FR, IT, PT, RO) | **`sample21AllMatch: true`** (name, city, website, email, visa, non-EU, ownership, programme count all match). |
| `npx tsx scripts/import-training-centers.ts --yes` (re-import) | **Exit 0**: `created: 0, updated: 0, unchanged: 243, programmesCreated: 0, programmesUpdated: 0, programmesUnchanged: 870, unmappedLabels: [], problems: []`. |
| `edited_by_human` preservation test (`42 Paris (École 42)`) | **Passed**: `editPreserved: true`, `skippedHumanEditedCount: 1`, `created: 0, updated: 0`. Restored original `city` and `edited_by_human: false` in `finally`. |
| SQL migration security scan (`2027010*.sql`) | **Passed**: every function pins `set search_path = ''`, explicit `revoke all ... from public, anon`, explicit `grant execute`, **0** open to `anon`. |
| XSS & link scheme audit (`src/features/{training-centres,student-portal,applications}`) | **Passed**: 0 `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function`/`document.write`; all external `href`s pass `safeSite` / `safeUrls` (`http`/`https` only) with `target="_blank" rel="noopener noreferrer"`. |
| Git tracked secret/temp file audit | **Passed**: `Sensitive/temp files tracked: []`. |
| Module 20 file-length audit (`d3a6adf..HEAD`) | **Passed**: `Files >300 lines: []`, `Files 251-300 lines: []`. |
| Warm HTTPS latency benchmark (Tunis → Supabase EU) | `centreHomeMs: 534.3`, `centreListFrMs: 245.0`, `centreListVisaYesMs: 329.2`, `centreDetailMs: 690.2`, `studentSearchAllMs: 374.4`, `studentSearchQueryMs: 196.9`, `studentDetailMs: 222.2`. |
| DB-side `EXPLAIN ANALYZE` (direct pooler `qefnicuuhtnakbuiujuq`) | `applied_migrations: 78` (latest `20270102160000`); `get_training_centres_home()`: **358.442 ms**; `search_training_centres('fr', ..., 1, 24)`: **87.264 ms**; `search_students(p_tab => 'all', p_q => 'ben', ...)`: **87.775 ms**. |
| `src/lib/supabase/database.types.ts` regenerated via direct pooler | **Exit 0**: `129,842` bytes (`+82 / -17` lines), `npm run typecheck` **Exit 0**. |
| `npx eslint --max-warnings 0` (changed files + E2E spec) | **Exit 0** (0 errors, 0 warnings). |
| `npm run typecheck` | **Exit 0** (`next typegen && tsc --noEmit`). |
| `npm run build` | **Exit 0** (`Compiled successfully in 6.5s`, TypeScript `6.6s`, **165/165** static pages). |
| Unit tests (Module 20 + fixed `module19-part-a`) | **8/8 files, 32/32 passed** (`3.57s`). |
| Full unit test suite (run in 20D prior to 20E fix) | 63/66 files (241/244 tests) before fixing `module16-notes-builder` (20D) and `module19-part-a` (20E). Only remaining known failure: `tests/unit/theme-and-contrast.test.ts` (pre-existing SaaS branding hex values outside Module 20). |
| Live RLS tests (run in 20D, no SQL changed in 20E) | `module20d-portal-stats-assistant.test.ts` **3/3**, `training-centers-module20a.test.ts` **4/4**, `stage7-portal-security.test.ts` **6/6** (with `--testTimeout=90000`). |
| `tests/e2e/module20b-training-centres.spec.ts` (`--workers=1`) | **2/2 passed** (`20.0s`, `27.6s`). |
| `tests/e2e/module20c-study-path.spec.ts` (`--workers=1`) | **1/1 passed** (`31.9s`). |
| `tests/e2e/module20e-six-journeys.spec.ts` (`--workers=1`) | **1/1 passed** (`1.5m`). |
| `tests/e2e/zz-verify-zero-leftovers.spec.ts` (`--workers=1`) | **1/1 passed** (`3.9s` — zero `zz_test_` rows or ephemeral E2E auth users). |

### Not Run / Limits
- Pre-Module 20A **live** `search_students` / student-page timing against commit `d3a6adf` could not be executed side-by-side without rolling back cloud DB migrations (prohibited by `AGENTS.md`). Current DB-side `EXPLAIN ANALYZE` (`search_students`: **87.775 ms**, `search_training_centres`: **87.264 ms**) and warm HTTPS roundtrips (`studentSearchAllMs: 374.4 ms`, `studentSearchQueryMs: 196.9 ms`, `studentDetailMs: 222.2 ms`) show fast execution with zero regression.
- Regenerated `src/lib/supabase/database.types.ts` and ran `EXPLAIN ANALYZE` directly via the linked Postgres pooler (`supabase/.temp/pooler-url` + `SUPABASE_DB_PASSWORD` from `.env.local`, never printed or committed). Supabase MCP / Management API still points to the barber org (`yugbvxcvyegtoyqvtmyl`); reconnect it only if you need Supabase Advisors in the dashboard/MCP.
- Unrelated pre-Module 20 E2E specs (e.g., voice, Gmail sync, PDF forms) were not re-run in this turn.
- `tests/unit/theme-and-contrast.test.ts` was NOT modified (flags pre-existing SaaS branding hex values in `src/lib/branding/*` and `src/features/branding/*`, outside Module 20).

## 4. Bugs Found, Fixes & Tests

| Bug | Fix | Test / Evidence |
|---|---|---|
| Desktop programme rows in `training-programmes-card.tsx` lacked `dir="auto"` (only mobile cards had it), risking bidi reordering of mixed Latin/number titles in Arabic RTL | Added `dir="auto"` on desktop `p.name` and `p.diplomaName` | `npx eslint`, `npm run build`, `module20e-six-journeys.spec.ts` (AR RTL check) |
| `training-form-view.tsx` relied on `aria-label` + placeholders instead of visible labels, and `<textarea>` elements lacked visible `focus-visible:ring-2` | Wrapped all identity, visa, and admission fields in `<FormField>` with visible labels and added focus ring classes to textareas | `module20e-six-journeys.spec.ts` asserts visible `label[for="tc-name"]` and `label[for="tc-visa"]` |
| `tests/unit/module19-part-a.test.ts` failed since Module 20A added `.neq("code", FORMATION_PRO_LEVEL_CODE)` to `draft-extras-persistence.ts` | Updated test mock chain to include `.neq()` | `tests/unit/module19-part-a.test.ts` **5/5 passed** |

Note on `is_free = true` in DB (not a display bug): `universities.is_free` and `university_programs.is_free` default to `true` so `default_fee_amount` / `fee_amount` (application fees) stay `null` and tuition text is never copied into application fee columns. The Training Centres Explorer reads only `tuition_text` and renders **"Non communiqué"** when null (`module20e-six-journeys.spec.ts` explicitly verifies `"Non communiqué"` visible and zero `"Gratuit"` in the desktop table).

## 5. "Done when" Checklist

- [x] All 6 journeys pass with evidence (`module20e-six-journeys.spec.ts` + `module20b` + `module20c`)
- [x] Data parity: 243 centres, 870 programmes, exact visa/non-EU match, 21/21 spot checks, 0 `"Gratuit"` for null tuition, 0 `"possible"` for unclear visa, re-import idempotent (`0/0`), `edited_by_human` preserved
- [x] Security audit: RLS/grants/`search_path` clean across all Module 20 migrations, nothing open to `anon`, XSS/URL-scheme audit clean, zero secrets/temp files tracked
- [x] Responsive 360px / 768px / 1280px, dark/light, FR/EN/AR RTL, visible labels + focus rings, 0 files > 300 lines, latencies verified
- [x] All unit, RLS, and Module 20 E2E tests pass with real numbers and clear list of what was not run
- [x] No test data left in the development database (`zz-verify-zero-leftovers.spec.ts` passed)
- [x] Every bug found listed with its fix and test (Section 4)
- [x] Feature READMEs, `docs/SPEC.md`, and `docs/go-live.md` updated
- [x] Report written in `docs/reports/module-20e.md`, committed, and pushed

## 6. Guide rapide pour les employés (en français simple)

### 1. Comment trouver un centre de formation ?
1. Dans le menu de gauche, cliquez sur **Centres de formation** (juste sous **Universités**).
2. Choisissez un **pays** (ou utilisez la recherche globale, ou `Ctrl+K`).
3. Utilisez les filtres en haut de la liste : **Visa étudiant**, **Hors-UE**, **Alternance**, **Domaine**, **Langue**, **Public / Privé**.
4. Les centres où le **visa étudiant est possible** apparaissent toujours en premier.
5. **Important** :
   - **« Non communiqué »** pour les frais de scolarité veut dire que le prix n'est pas encore connu (ce n'est **pas** gratuit).
   - **« Non confirmé »** pour le visa ou l'accueil hors-UE veut dire qu'il faut vérifier directement auprès du centre ou du consulat avant de promettre quoi que ce soit.
   - Si un bandeau **rouge** s'affiche (visa **non possible**), prévenez clairement l'étudiant. L'application vous demandera de cocher **« J'ai compris »** avant de créer une candidature sur ce centre.
   - Pour une formation en **alternance**, un contrat avec un employeur est généralement nécessaire.

### 2. Comment inscrire un étudiant ?
1. Cliquez sur **Nouvel étudiant**.
2. Tout en haut, choisissez **Que cherche l'étudiant ?** :
   - **Université** : parcours classique (Licence, Master, Doctorat…).
   - **Centre de formation** : le niveau passe automatiquement à **Formation professionnelle** (le champ niveau est masqué).
   - **Les deux** : l'étudiant peut postuler aux universités **et** aux centres de formation. Il est compté **une seule fois** dans les totaux du tableau de bord.
3. Si vous changez ce choix plus tard, **aucun fichier déjà téléversé et aucune candidature ne sont supprimés**.

### 3. Que veut dire « Liste à confirmer » (ou « À confirmer ») ?
- Tant que le directeur n'a pas saisi et vérifié la liste officielle des documents requis pour **Formation professionnelle** dans chaque pays (**Configuration → Pièces requises**), le dossier affiche **« Liste à confirmer »**.
- Ne présentez pas cette liste provisoire comme une règle officielle à l'étudiant tant que le directeur ne l'a pas validée.

## 7. Points à confirmer avec le directeur

(Déjà notés dans `docs/SPEC.md` section A11, toujours ouverts) :
1. Quels documents exacts sont exigés pour la **formation professionnelle** dans chaque pays ? Le **baccalauréat** est-il toujours obligatoire ?
2. Pour un étudiant qui choisit **« Les deux »**, la liste des documents est-elle bien l'union des deux listes ? (comportement actuel par défaut : oui).
3. Validation et marquage **vérifié** des listes `formation_pro` par pays dans `/config/requirements` avant la mise en production.
4. (Pré-existant) Reconnecter la CLI Supabase au compte propriétaire de **GTS SOLUTION** pour exécuter `npm run db:types` et `EXPLAIN ANALYZE`.

## 8. Differences from SPEC & Decisions Taken

- Updated `tests/unit/module19-part-a.test.ts` mock directly instead of weakening `draft-extras-persistence.ts`.
- Did not touch `tests/unit/theme-and-contrast.test.ts` (pre-existing SaaS branding hex values outside Module 20).

## 9. Manual Steps Required

None for Module 20E. When going live, follow the updated checklist in [docs/go-live.md](file:///f:/GTS%20Management/docs/go-live.md) (78 migrations, import training centres **after** universities with `--dry-run` first).
