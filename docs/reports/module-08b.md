# Module 8B Report — University Catalog and University Explorer

## 1. Summary
Implemented the agency university catalog, normalized academic study-field taxonomy, idempotent JSON importer (`411` institutions + `3` seeded application platforms), and full multilingual **University Explorer** (`fr`, `en`, `ar` with RTL support):
- **Database schema, triggers & RLS:** Added tables `study_fields`, `study_field_aliases`, `universities`, `university_levels`, `university_study_fields`, `university_programs`, `university_document_types`, `university_favourites`, and `university_reports`, plus `students.desired_study_field_id` FK, search/filter GIN & B-tree indexes, `merge_universities()` admin RPC, audit triggers, and strict RLS (`university_favourites` private per user; staff read/add/edit; admin-only deactivation, merging, study-field administration, report resolution, and imports).
- **Study fields taxonomy & importer:** Normalized `272` specialty labels from `supabase/data/universities_tunisian_students.json` into `35` localized study fields with `0` unmapped labels, built `scripts/import-universities.ts` (idempotent via `source_key = country::name` with automatic teaching-language detection from requirement text and `level` code mapping including `"Doctorate"` -> `"doctorat"`), seeded `Campus France / Études en France`, `Universitaly`, and `uni-assist` as `platform` entries, and added an admin dry-run preview & apply UI at `/[locale]/universities/import`.
- **University Explorer & Student integration:** Added `/universities` (country summary cards), `/universities/country/[code]` (URL-synced filters for level, study field, city/region, doctorate, teaching language, agency usage, search, sorting, cards/table view, and server pagination), `/universities/[id]` (source/verification warning, level tabs, programs, staff notes, favourites, outdated-info reporting, admin merge/deactivate), `/universities/fields` & `/universities/fields/[code]`, `/universities/compare` (2–3 side-by-side), `/universities/favourites`, `/universities/reports`, `/config/study-fields`, `"Universities"` sidebar navigation, and optional `desiredStudyFieldId` on the student form and student file page.

## 2. Files Created, Changed, or Deleted & Migrations Added
- **Data commit already recorded (`7478770`):** Moved `universities_tunisian_students.json`, `tunisian_student_visa_scholarships.json`, and `tunisian_student_visa_scholarships_additions_2026-12-18.json` into `supabase/data/` unchanged alongside `docs/SPEC.md` (`data: research files`).
- **Migrations added:**
  - `supabase/migrations/20261218010000_module8b_universities_catalog.sql`
  - `supabase/migrations/20261218010100_seed_study_fields_and_platforms.sql`
- **Created in `src/features/universities/`:** `README.md`, `types.ts`, `schemas.ts`, `study-field-catalog-part1.ts`, `study-field-catalog-part2.ts`, `study-field-catalog-part3.ts`, `study-field-catalog.ts`, `importer.ts`, `queries-helpers.ts`, `queries-explorer.ts`, `queries.ts`, `actions.ts`, `admin-actions.ts`, `index.ts`, and `components/`: `university-badges.tsx`, `explorer-home-view.tsx`, `country-filters-bar.tsx`, `country-explorer-view.tsx`, `university-detail-dialogs.tsx`, `university-detail-tabs.tsx`, `university-detail-view.tsx`, `university-form-view.tsx`, `specialty-explorer-view.tsx`, `compare-universities-view.tsx`, `favourites-view.tsx`, `admin-import-view.tsx`, `admin-reports-view.tsx`, `admin-study-fields-view.tsx`.
- **Created routes (`src/app/[locale]/(app)/`):**
  - `universities/page.tsx`, `universities/loading.tsx`, `universities/error.tsx`
  - `universities/country/[code]/page.tsx`
  - `universities/new/page.tsx`
  - `universities/[id]/page.tsx`, `universities/[id]/edit/page.tsx`
  - `universities/fields/page.tsx`, `universities/fields/[code]/page.tsx`
  - `universities/compare/page.tsx`
  - `universities/favourites/page.tsx`
  - `universities/import/page.tsx`
  - `universities/reports/page.tsx`
  - `config/study-fields/page.tsx`
- **Created CLI & tests:** `scripts/import-universities.ts`, `tests/unit/universities-mapping.test.ts`, `tests/rls/universities-module8b.test.ts`, `tests/e2e/universities-explorer.spec.ts`.
- **Modified:** `src/lib/supabase/database.types.ts` (regenerated via `npm run db:types`), `src/components/layout/sidebar-nav-list.tsx`, `src/app/[locale]/(app)/layout.tsx`, `src/components/ui/combobox.tsx` (added `"aria-label"` forwarding), `src/features/config/components/config-section-nav.tsx`, `src/features/students/types.ts`, `src/features/students/schemas.ts`, `src/features/students/actions.ts`, `src/features/students/queries.ts`, `src/features/students/components/student-form-fields.tsx`, `src/features/students/components/use-student-form.ts`, `src/features/students/components/student-detail-view.tsx`, `src/app/[locale]/(app)/students/[id]/edit/page.tsx`, `src/features/activity/constants.ts`, `src/features/activity/types.ts`, `src/features/activity/format-values.ts`, `src/features/activity/format-activity.ts`, `src/features/activity/queries.ts`, `messages/fr.json`, `messages/en.json`, `messages/ar.json`.
- **Line-count check:** Zero hand-authored `.ts` or `.tsx` files in `src/` or `tests/` exceed 250 lines (`university-detail-view.tsx` = 248 lines, `date-picker.tsx` = 241 lines). Generated `src/lib/supabase/database.types.ts` = 654 lines (excluded by ESLint override).

## 3. Commands Run & Observed Results
- `npx supabase db push --remote` & `npm run db:types`: exited `0`; both Module 8B migrations applied and `src/lib/supabase/database.types.ts` regenerated.
- `node scripts/import-universities.ts` (run twice consecutively after the final edit to `importer.ts`):
  - Run 1: `{ mode: "applied", file: "universities_tunisian_students.json", totalParsed: 411, created: 0, updated: 3, unchanged: 408, unmappedSpecialties: [], problems: [] }`, exit `0`.
  - Run 2: `{ mode: "applied", file: "universities_tunisian_students.json", totalParsed: 411, created: 0, updated: 0, unchanged: 411, unmappedSpecialties: [], problems: [] }`, exit `0`.
- `npm run lint` (`eslint --max-warnings 0`, after final edit): exited `0` (`0` errors, `0` warnings).
- `npm run typecheck` (`next typegen && tsc --noEmit`, after final edit): exited `0`.
- `npm run test` (`vitest run`, after final edit): exited `0` (`15` test files, `44` tests passed — includes `tests/unit/universities-mapping.test.ts` (3 tests), `tests/rls/universities-module8b.test.ts` (4 tests), and `tests/unit/messages.test.ts` (3 tests)).
- `npm run build` (`next build`, after final edit): exited `0` (`69/69` build pages processed).
- `npm run test:e2e` (`playwright test`, after final edit): exited `0` (`6` specs passed in `51.2s`: `first-login-password`, `config-management`, `staff-audit`, `students-management`, `documents-checklist`, `universities-explorer`).

## 4. "Done When" Checklist
- **411 universities imported in development database with levels and fields:** Done — verified by `scripts/import-universities.ts` (`totalParsed: 411`, `problems: []`) and `tests/rls/universities-module8b.test.ts` (`importedCount === 411` + `3` seeded platforms).
- **Running import twice changes nothing:** Done — second consecutive `node scripts/import-universities.ts` run printed `{ created: 0, updated: 0, unchanged: 411 }` and `tests/rls/universities-module8b.test.ts` dry-run re-import test passed (`unchanged: 411`).
- **"Germany + Master + Computer science" and "France + Doctorate" return matching universities:** Done — verified in `tests/rls/universities-module8b.test.ts` (both queries return `> 5` matching active universities) and interactively in `tests/e2e/universities-explorer.spec.ts` (`level=master&field=computer_science` on `/fr/universities/country/de`).
- **Every specialty label is mapped or listed:** Done — `tests/unit/universities-mapping.test.ts` verifies `272` distinct specialty labels map 100% into `35` fields (`unmapped === []`); full mapping table included in Section 10 below.
- **Lint (zero warnings), typecheck, test, build, test:e2e pass; no file over 300 lines:** Done — all commands exited `0`; max hand-authored `.ts`/`.tsx` file length is 248 lines.

## 5. Skills Used
- **`ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/`):** Consulted `SKILL.md` and ran `python .agents/skills/ui-ux-pro-max/scripts/search.py "catalog directory cards filter bar" --domain ux -n 5` and `python .agents/skills/ui-ux-pro-max/scripts/search.py "comparison table tabs detail badge" --domain ux -n 5` to structure the country summary cards, URL-synced multi-filter bar, cards/table toggle, level tabs, and responsive comparison matrix using semantic tokens only.

## 6. Differences from `docs/SPEC.md` & Decisions Taken
- **Study-field taxonomy size (`35` fields):** Grouped `272` raw specialty strings into `35` localized academic fields in French, English, and Arabic (table in Section 10). Unmapped list = empty (`0` labels dropped).
- **"Already used by agency" filter (`used=1`) & Agency History / Start Application buttons:** Implemented the URL filter toggle (`used=1`), the "Start application" disabled placeholder button, and the "Agency history" tab section with clear translated hints stating full dossier linking unlocks when applications ship in Module 8C.
- **Teaching-language detection edge case:** `detectTeachingLanguages` strips negated phrases (`"no French required"`, `"Italian is not required"`) without swallowing trailing positive clauses (`"... for English tracks"`), and falls back to the country's default official language(s) when requirement text mentions no language.
- **Node 26 ESM compatibility (`scripts/import-universities.ts`):** `tsconfig.json` uses `moduleResolution: "bundler"` (extensionless TS imports), while Node CLI runs `.ts` directly; loaded `src/features/universities/importer.ts` from `scripts/import-universities.ts` via `createRequire` so `importer.ts` stays shared between Next.js Server Actions and the CLI script without duplicate logic.

## 7. Problems, Known Limits & Open Questions
- Empty-state illustrations remain clean `EmptyState` icon slots (user deferred Storyset MCP setup to a dedicated later task).
- `supabase/data/tunisian_student_visa_scholarships*.json` files remain uncommitted/untouched on purpose; their import belongs to Module 8D.
- Student list pages currently omit a desired-study-field column/filter to keep the students list clean; full multi-filter search comes in Module 9.

## 8. Manual Steps Required
- None for Module 8B: migrations are already pushed to Supabase project `qefnicuuhtnakbuiujuq`, and the `411` universities + `3` platforms + `35` study fields + `272` aliases are already seeded and verified.

## 9. How to Test It Yourself
1. Start `npm run dev` and open `/fr/login`.
2. Sign in as an **employee** and click **Universités** in the sidebar to see the 7 country cards with flags, institution counts, doctorate counts, and top fields.
3. Click **Allemagne** (`/fr/universities/country/de`), filter **Niveau = Master** and **Domaine = Informatique**, verify `?level=master&field=computer_science` updates in the URL, and toggle **Cartes** / **Tableau**.
4. Select 2 universities with **Comparer** -> click **Comparer la sélection** to inspect the side-by-side comparison table.
5. Open a university page: review the official-site verification warning, switch between **Licence / Master / Doctorat / Programmes** tabs, toggle **Favori**, submit **Signaler une info obsolète**, and open `/fr/universities/favourites`.
6. Sign in as **admin**: open `/fr/universities/reports` to mark the report fixed/dismissed, `/fr/universities/import` to preview an uploaded JSON file before applying, `/fr/config/study-fields` to edit localized fields, and test **Domaine d'études souhaité** when adding or editing a student under `/fr/students/new`.

## 10. Study Fields & Specialty Mapping Table (37 Fields → 272 Aliases, 0 Unmapped)

| Code | Français (`fr`) | English (`en`) | العربية (`ar`) | Mapped Specialty Labels (`272` total) |
| --- | --- | --- | --- | --- |
| `computer_science` | Informatique | Computer Science | علوم الحاسب والمعلوماتية | Computer Science; Computer Science and Information Systems; Computer Science and Multimedia; Control and Computer Engineering; Informatics; Information Management; Health Informatics |
| `ai_data_science` | Intelligence artificielle et données | AI & Data Science | الذكاء الاصطناعي وعلم البيانات | Artificial Intelligence; Artificial Intelligence and Data Science; Data Science; Data Science and Artificial Intelligence |
| `engineering` | Ingénierie générale | Engineering | الهندسة العامة | Engineering; Engineering and Architecture; Engineering and Technology; Sciences and Technology; Technologies; Technology; Technology and Management; Materials Science and Technology |
| `electrical_electronics` | Génie électrique et électronique | Electrical & Electronic Engineering | الهندسة الكهربائية والإلكترونية | Electrical Engineering; Electrical Engineering and Industrial Computing; Electronics; Networks and Telecommunications |
| `mechanical_industrial` | Génie mécanique et industriel | Mechanical & Industrial Engineering | الهندسة الميكانيكية والصناعية | Mechanical Engineering; Mechanical and Industrial Engineering; Industrial Engineering; Industrial Process Engineering |
| `civil_urban_engineering` | Génie civil et urbanisme | Civil Engineering & Urban Planning | الهندسة المدنية والتخطيط العمراني | Civil Engineering; Civil Engineering and Sustainable Construction; Urban Engineering; Urban Planning; Geodesy; Geomatics |
| `aerospace` | Aérospatial | Aerospace | هندسة الطيران والفضاء | Aerospace; Aerospace Engineering |
| `energy` | Énergie | Energy | الطاقة | Energy; Energy Engineering; Energy Sciences; Energy Transition and Science and Engineering; Renewable Energy; Petroleum Engineering |
| `transport_logistics_maritime` | Transport, logistique et maritime | Transport, Logistics & Maritime | النقل واللوجستيك والبحار | Marine Engineering; Marine Sciences; Maritime Studies; Maritime Transport and Navigation; Maritime-Port Engineering; Navigation; Port Management and Logistics; Transport; Transport Sciences; Logistics; Industrial Logistics |
| `architecture` | Architecture | Architecture | الهندسة المعمارية | Architecture |
| `mathematics` | Mathématiques | Mathematics | الرياضيات | Mathematics; Applied Mathematics and Statistics |
| `physics_chemistry` | Physique et chimie | Physics & Chemistry | الفيزياء والكيمياء | Physics; Quantum Technologies and Physics; Chemistry |
| `natural_sciences` | Sciences naturelles et géosciences | Natural & Earth Sciences | العلوم الطبيعية وعلوم الأرض | Sciences; Natural Sciences; Geosciences; Geosciences and Environment; Geography; Mountain Sciences |
| `biology_biotech` | Biologie et biotechnologies | Biology & Biotechnology | الأحياء والتكنولوجيا الحيوية | Biology; Biology and Biotechnology; Biology and Health; Biological Engineering; Biotechnology; Biotechnology and Life Sciences; Life Sciences; Life Sciences and Biotechnology |
| `environmental_sciences` | Sciences de l'environnement | Environmental Sciences | علوم البيئة | Environmental Sciences; Environmental Science and Technology; Biodiversity and Environmental Education; Environmental Education |
| `agriculture_food` | Agriculture et alimentation | Agriculture & Food Sciences | الفلاحة وعلوم الأغذية | Agriculture; Agrarian Sciences; Agricultural Sciences; Agricultural Sciences and Natural Resources; Agriculture and Agroecology; Agriculture and Forestry; Animal Sciences; Forestry; Horticulture; Food Science; Food Science and Nutrition |
| `medicine` | Médecine | Medicine | الطب | Medicine; Medicine and Biology; Medicine and Surgery |
| `dentistry` | Médecine dentaire | Dentistry | طب الأسنان | Dentistry |
| `pharmacy` | Pharmacie | Pharmacy | الصيدلة | Pharmacy; Pharmacy and Nutraceutics |
| `veterinary_medicine` | Médecine vétérinaire | Veterinary Medicine | الطب البيطري | Veterinary Medicine |
| `nursing_allied_health` | Sciences infirmières et paramédical | Nursing & Allied Health | التمريض والعلوم شبه الطبية | Nursing; Nursing and Health; Nursing and Health Professions; Nursing Sciences; Kinetotherapy and Special Motricity; Logopaedics; Motor Rehabilitation; Speech and Language Therapy; Speech Therapy |
| `health_sciences` | Sciences de la santé | Health Sciences & Public Health | علوم الصحة والصحة العامة | Health; Health Sciences; Health Sciences and Bioethics; Health and Social Protection; Health Promotion; Health Promotion and Prevention; Public Health; Biomedical Engineering; Exercise and Nutrition Science |
| `economics` | Économie | Economics | العلوم الاقتصادية | Economics; Economics and Finance; Public Economy |
| `finance_accounting` | Finance et comptabilité | Finance & Accounting | المالية والمحاسبة | Finance; Accounting; Economics, Finance and Computing |
| `business_management` | Gestion et commerce | Business & Management | التصرف وإدارة الأعمال | Management; Business; Business Administration; Business Administration and International Management; Business and Accounting; Business and Administration Management; Business and Management; Business Sciences; Business Sciences and Law; Economics and Business; Economics and Management; Administration; Administrative Sciences; International Trade; Marketing |
| `law_public_admin` | Droit et administration publique | Law & Public Administration | القانون والإدارة العامة | Law; Law and Public Administration; Public Administration; Public Management; Public Policy; State and Administration in Europe (Law) |
| `political_international` | Sciences politiques et relations internationales | Political Science & International Relations | العلوم السياسية والعلاقات الدولية | Political Science; International Affairs; International Cooperation and Development; International Relations; International Relations and Development Cooperation; International Relations and Human Rights; Social and Political Sciences; Intercultural Relations and Integration |
| `psychology` | Psychologie | Psychology | علم النفس | Psychology; Applied Psychology; Psychology (Learning and Counselling) |
| `social_sciences` | Sciences sociales et travail social | Social Sciences & Social Work | العلوم الاجتماعية والعمل الاجتماعي | Social Sciences; Social Sciences and Humanities; Social Sciences and Law; Social Sciences for Sustainability and International Cooperation; Social Work; Sociology |
| `humanities_history` | Lettres, histoire et philosophie | Humanities, History & Philosophy | الآداب والتاريخ والفلسفة | Humanities; Humanities and Communication; Arts and Humanities; History; History and Humanities; Philosophy; Theology; Asian and African Studies; Cultural Heritage Conservation; Cultural Studies and Cultural Management |
| `languages_translation` | Langues, linguistique et traduction | Languages & Translation | اللغات واللسانيات والترجمة | Languages; Linguistics; Linguistics and Intercultural Communication; Literature; Philology; Modern Languages and Cultural Heritage; Language and Cultural Mediation; Italian Language and Culture; Italian Literature and Arts; Teaching Italian to Foreigners; Translation and Interpreting; Translation and Language Teaching |
| `communication_media` | Communication, médias et journalisme | Communication, Media & Journalism | الإعلام والاتصال والصحافة | Communication; Media; Media Studies; Journalism; Audiovisual and Multimedia Communication; International and Advertising Communication; Cultural and Media Education |
| `education` | Sciences de l'éducation et enseignement | Education & Teaching | علوم التربية والتعليم | Education; Education and Social Sciences; Education and Teacher Training; Educational Sciences; Early Childhood Education; Pre-Primary Education; Kindergarten Education; Primary Education; Lower Secondary Education; Upper Secondary Education; Secondary Education; Special Needs Education; Subject Didactics; Teacher Education; Teacher Education (Primary and Secondary); Teacher Education (Primary, Secondary and Special Education); Teacher Education (Primary, Secondary and Vocational Education); Teacher Education (Primary, Secondary, Special and Vocational Education); Adult and Further Education; Vocational Education; Vocational Education and Training; Vocational Pedagogy; Vocational Teacher Education; Engineering Education; Engineering Education and Vocational Teacher Education; School Development; Higher Education and Research Management; International Education Management; Media and Computer Science Education; Media and Education Management; E-Learning and Media Education; Distance Learning; Intercultural Education, Migration and Multilingualism |
| `arts_design` | Arts, design et textile | Arts & Design | الفنون والتصميم | Arts; Arts and Design; Arts, Communication and Multimedia; Arts, Design and Animation; Applied Arts; Art Education; Art History; Design; Design and Art; Design and Arts; Fashion; Fine Arts; Media Arts and Design; Media and Design; Textiles; Visual Arts |
| `performing_arts` | Arts du spectacle, cinéma et musique | Performing Arts, Film & Music | الفنون المسرحية والسينما والموسيقى | Acting; Choreography; Cinema; Dance; Film; Film and Media; Music; Music Education; Music Pedagogy; Performing Arts; Puppetry; Scenography and Artistic Event; Theatre; Theatre and Film; Theatre Directing; Theatre Studies |
| `sport_sciences` | Sciences du sport | Sport Sciences | علوم الرياضة والتربية البدنية | Sport; Sport Management; Sport Science and Techniques; Sport Sciences; Sports; Sports Science; Adapted Physical Activities; Physical Education and Sport; Preventive and Adapted Physical Activity; Health and Physical Activity; Education, Communication and Sport; Sport and Exercise Sciences; Sport and Leisure; Sport and Motor Performance |
| `tourism_hospitality` | Tourisme, hôtellerie et gastronomie | Tourism & Hospitality | السياحة والفندقة | Tourism; Tourism and Intercultural Communication; Tourism, Sports and Leisure; Hospitality; Hospitality and Hotel Management; Hospitality and Tourism; Catering and Culinary Arts; Made in Italy, Food and Hospitality |

- **Unmapped specialty labels:** `0` (`none`).
