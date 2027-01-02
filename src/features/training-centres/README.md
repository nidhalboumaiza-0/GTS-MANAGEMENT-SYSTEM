# Training Centres Feature

Catalog Explorer and CRUD for vocational training centres (*centres de formation*), stored in `public.universities` with `kind = 'training_center'` and a 1:1 `public.training_center_details` row. No parallel `training_centers` or applications table exists.

## Public Entry Points
- `index.ts` — exports Explorer views, form views, compare view, Server Actions, types, and formatting helpers.
- `queries.ts` (`server-only`) — server queries backed by `get_training_centres_home()` and `search_training_centres(...)` RPCs.
- Reuses shared components from `@/features/universities` (`FavouriteButton`, `ReportOutdatedDialog`, `UniversityContactsCard`, `UniversityTranslationCard`) and `@/features/applications` (`StartApplicationButton`, `UniversityAgencyHistoryPanel`).

## Key Rules
- Unknown tuition (`tuition_text IS NULL`) always renders **"Non communiqué"**, never **"Gratuit"**.
- `student_visa` and `accepts_non_eu` are 3-state (`yes` / `no` / `unclear`) with icon + text badges; `no` and `unclear` show top warning banners.
- Edits made via the UI set `edited_by_human = true`, so future re-imports of `supabase/data/training_centers_all_countries.json` skip overwriting them.
- All external URLs are sanitized to `http:` / `https:` only.

## Tables & RPCs
- Tables: `universities` (`kind = 'training_center'`), `training_center_details`, `university_programs` (8 nullable vocational columns), `university_study_fields` (incl. 6 vocational fields).
- RPCs: `get_training_centres_home`, `search_training_centres`, `search_training_centres_for_assistant`.
