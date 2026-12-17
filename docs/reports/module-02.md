# Module 2 Report: Design System and UI Kit

## 1. Summary
Defined the GTS Management design system in `design-system/MASTER.md` and `src/styles/tokens.css` (three-layer primitive, semantic, and component tokens connected to Tailwind v4 via `@theme inline`, light theme only), loaded `Plus Jakarta Sans` and `IBM Plex Sans Arabic` via `next/font/google`, built all 17 UI kit components and the responsive RTL-ready `AppShell`, created the dev-only `/[locale]/dev/preview` page (returning `404` in production builds), reviewed and fixed mobile touch-target and badge-icon UX findings with Playwright, and captured French and Arabic desktop/360px screenshots.

## 2. Files created, changed, or deleted, and migrations added
### Created
- Design system: `design-system/MASTER.md`, `design-system/pages/.gitkeep` (persisted via `ui-ux-pro-max`, refined and approved)
- UI kit (`src/components/ui/`):
  - `input.tsx` (`Input`, `FormField`)
  - `select.tsx` (Radix `Select`)
  - `combobox.tsx` (Radix `Popover` searchable listbox)
  - `date-picker.tsx` (Radix `Popover` localized calendar)
  - `data-table.tsx` (table on desktop, card stack on `< 768px`)
  - `card.tsx`
  - `badge.tsx` (`Badge`, `DocumentStatusBadge` for all 6 rule-5 statuses, `FileStatusBadge` for `open`/`completed`/`archived`)
  - `tabs.tsx` (Radix `Tabs`)
  - `dialog.tsx` (Radix `Dialog`)
  - `confirm-dialog.tsx` (Radix `AlertDialog`)
  - `toast.tsx` (`AppToastProvider`, `useToast` via Radix `Toast`)
  - `empty-state.tsx`
  - `skeleton.tsx`
  - `progress-bar.tsx`
  - `file-dropzone.tsx`
  - `chart-wrapper.tsx`
- Layout & preview: `src/components/layout/app-shell.tsx`, `src/components/layout/preview-showcase.tsx`, `src/app/[locale]/dev/preview/page.tsx`
- Screenshots: `docs/reports/img/preview-fr-desktop.png`, `docs/reports/img/preview-ar-desktop.png`, `docs/reports/img/preview-fr-mobile-360.png`, `docs/reports/img/preview-ar-mobile-360.png`
- Report: `docs/reports/module-02.md`

### Changed
- `src/styles/tokens.css`: Full 3-layer design token system + `@theme inline` Tailwind v4 mapping.
- `src/app/globals.css`: Removed `.dark` / `@custom-variant dark`; imported `src/styles/tokens.css` and base accessibility/reduced-motion rules.
- `src/app/[locale]/layout.tsx`: Replaced `Geist` / `Geist_Mono` with `Plus_Jakarta_Sans` (`--font-latin`) and `IBM_Plex_Sans_Arabic` (`--font-arabic`), and wrapped children in `AppToastProvider`.
- `src/components/ui/button.tsx`: Re-themed using semantic/component tokens and `44px` mobile touch targets (`min-h-touch`).
- `src/components/layout/language-switcher.tsx`: Updated spacing and `44px` mobile touch targets.
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`: Added translations for all UI kit components, statuses, `AppShell`, and preview page.

### Migrations added
- None (Module 2).

## 3. Commands run and results
- Token/RTL/hex/arbitrary static scan across `src/components/` and `src/app/`: **passed** (`SCAN_ISSUES=0` — zero hex colors, color functions, inline `style={{}}`, physical directional classes, or arbitrary Tailwind dimensions).
- `npm run lint` (`eslint`): **passed** (exit code `0`).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (exit code `0`).
- `npm run test` (`vitest run`): **passed** (exit code `0`; `2` test files, `4` tests passed including `messages.test.ts`).
- `npm run build` (`next build`): **passed** (exit code `0`).
- Production `404` check (`npm run start -- --port 3001`): **passed** (`PROD_PREVIEW_fr=404`, `PROD_PREVIEW_en=404`, `PROD_PREVIEW_ar=404`).
- Playwright verification (`1440x900` and `360x800` on `/fr/dev/preview` and `/ar/dev/preview` under `npm run dev`): **passed**:
  - `DESKTOP_FR`: `lang="fr"`, `dir="ltr"`, `overflow=false` (`1440/1440`), `tableVisible=true`, `bodyFont` starts with `"Plus Jakarta Sans"`
  - `DESKTOP_AR`: `lang="ar"`, `dir="rtl"`, `overflow=false` (`1440/1440`), `tableVisible=true`, `bodyFont` starts with `"IBM Plex Sans Arabic"`
  - `MOBILE_FR`: `overflow=false` (`360/360`), `tableVisible=false` (cards rendered), all visible controls `>= 44px` (only `sr-only` skip link is `1x1` until focused)
  - `MOBILE_AR`: `overflow=false` (`360/360`), `tableVisible=false` (cards rendered), all visible controls `>= 44px`
  - `INTERACTION_FR`: `Dialog` open/close, `ConfirmDialog` confirmation, and `Toast` appearance verified
  - `CONSOLE_ERRORS=[]`, `PAGE_ERRORS=[]`

### Palette WCAG AA Contrast Ratios (Computed)
| Pair | Contrast Ratio | Standard |
|---|---:|---|
| Text `#0F172A` on Background `#F8FAFC` | `17.06:1` | AAA / AA pass |
| Text `#0F172A` on Surface `#FFFFFF` | `17.85:1` | AAA / AA pass |
| Text `#0F172A` on Muted `#F1F5F9` | `16.30:1` | AAA / AA pass |
| Muted Text `#475569` on Background `#F8FAFC` | `7.24:1` | AAA / AA pass |
| Muted Text `#475569` on Surface `#FFFFFF` | `7.58:1` | AAA / AA pass |
| Muted Text `#475569` on Muted `#F1F5F9` | `6.92:1` | AA pass |
| White `#FFFFFF` on Primary `#1D4ED8` | `6.70:1` | AA pass |
| White `#FFFFFF` on Primary Hover `#1E40AF` | `8.72:1` | AAA / AA pass |
| Primary `#1D4ED8` on Surface `#FFFFFF` | `6.70:1` | AA pass |
| Primary `#1D4ED8` on Background `#F8FAFC` | `6.41:1` | AA pass |
| Primary `#1D4ED8` on Primary Subtle `#EFF6FF` | `6.16:1` | AA pass |
| Success `#166534` on Success Subtle `#DCFCE7` | `6.49:1` | AA pass |
| White `#FFFFFF` on Success Solid `#15803D` | `5.02:1` | AA pass |
| Warning `#92400E` on Warning Subtle `#FEF3C7` | `6.37:1` | AA pass |
| White `#FFFFFF` on Warning Solid `#B45309` | `5.02:1` | AA pass |
| Danger `#991B1B` on Danger Subtle `#FEE2E2` | `6.80:1` | AA pass |
| White `#FFFFFF` on Danger Solid `#DC2626` | `4.83:1` | AA pass |
| Info `#334155` on Info Subtle `#F1F5F9` | `9.45:1` | AAA / AA pass |
| White `#FFFFFF` on Info Solid `#475569` | `7.58:1` | AAA / AA pass |
| Input Border `#7C8DA3` on Surface `#FFFFFF` | `3.39:1` | WCAG 1.4.11 UI boundary pass (`>= 3:1`) |
| Focus Ring `#1D4ED8` on Surface `#FFFFFF` | `6.70:1` | WCAG Focus pass (`>= 3:1`) |

## 4. "Done when" checklist
- [x] **Changing one token changes the whole app**: All components use Tailwind utilities mapped through `@theme inline` to `src/styles/tokens.css` semantic/component/primitive layers.
- [x] **No hex value and no arbitrary value in components**: Verified `SCAN_ISSUES=0` across `src/components/` and `src/app/`.
- [x] **Preview page is correct in French and Arabic at 360 px and on desktop**: Verified in Playwright (`overflow=false`, RTL mirrored, fonts switched, cards on mobile, table on desktop) and visually inspected in `docs/reports/img/`.
- [x] **Dev-only preview returns 404 in production builds**: Verified `/fr/dev/preview`, `/en/dev/preview`, `/ar/dev/preview` all return HTTP `404` under `npm run start`.
- [x] **`lint`, `typecheck`, `test`, and `build` pass**: All exited with code `0` after the final edit.

## 5. Skills used and for what
- `ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/SKILL.md`): Ran `--design-system --persist` and focused queries (`"B2B SaaS admin dashboard data tables" --density 8`, `"sans arabic" --domain google-fonts`, `"minimal" --domain style`, and `--domain ux` for `table`, `form validation`, `touch target`).
- `frontend-design` (`C:\Users\Nidhal\.gemini\config\skills\frontend-design\SKILL.md`): Guided restrained admin visual hierarchy, clear typography, and non-decorative layout structure.
- `make-interfaces-feel-better` (`C:\Users\Nidhal\.gemini\config\plugins\ecc\skills\make-interfaces-feel-better\SKILL.md`): Guided `tabular-nums`, explicit transition property lists, concentric radii, and `>= 44px` mobile hit areas.
- `verification-before-completion` (`C:\Users\Nidhal\.gemini\config\skills\verification-before-completion\SKILL.md`): Re-ran scan, `lint`, `typecheck`, `test`, `build`, Playwright audit, and production `404` check after fixing UX findings.

## 6. Differences from the SPEC and decisions taken
- **Rejected first `ui-ux-pro-max` proposal**: The initial multi-topic prompt caused `search.py` to match `Sustainable Energy / Climate Tech` (`Organic Biophilic` green `#059669` / `#ECFDF5`, `Fira Code` + `Fira Sans`). Rejected because: (1) green wellness palette conflates brand identity with success status, (2) `Fira Sans` lacks Arabic glyphs, and (3) standard marketing hero patterns do not fit an internal data-table admin app. Replaced with the approved `Minimalism & Swiss Style` + Trust Blue (`#1D4ED8`) + `7/10` density + `Plus Jakarta Sans` & `IBM Plex Sans Arabic` system in `design-system/MASTER.md`.
- **No extra dependencies added for ChartWrapper, DatePicker, Combobox, or Toast**: Built `Select`, `Tabs`, `Dialog`, `ConfirmDialog`, `Toast`, `Combobox`, and `DatePicker` on the already-installed `radix-ui` primitives + `next-intl`, and built `ChartWrapper` with token-styled SVG bars, avoiding unapproved dependency additions (`recharts`, `cmdk`, `sonner`, `react-day-picker`).

## 7. Problems, known limits, and open questions
- **UX issues found and fixed during preview review**:
  1. `Combobox` and `DatePicker` clear (`X`) buttons initially measured `28×28px` on mobile; moved to `flex items-center gap-2` with `min-h-touch min-w-touch` (`44×44px`) on mobile.
  2. One warning badge in `preview-showcase.tsx` lacked an icon; added `AlertTriangle` so every status badge shows both text and icon.
- `ChartWrapper` currently includes a lightweight horizontal bar visualization in pure SVG/CSS tokens; if Module 10 needs multi-series or pie/line charts via `recharts` (`shadcn charts`), installing `recharts` can be approved when starting Module 10.

## 8. Manual steps you must do
- None for Module 2.

## 9. How you can test it yourself (PowerShell)
```powershell
npm run lint
npm run typecheck
npm run test
npm run build
npm run dev
```
- In dev mode (`npm run dev`), open `http://localhost:3000/fr/dev/preview` and `http://localhost:3000/ar/dev/preview` at desktop and `360px` width to inspect all components, RTL layout, and Arabic typography.
- In production mode (`npm run start`), open `http://localhost:3000/fr/dev/preview` to confirm HTTP `404`.

### Preview Screenshots
- [French Desktop (1440px)](file:///f:/GTS%20Management/docs/reports/img/preview-fr-desktop.png)
- [Arabic RTL Desktop (1440px)](file:///f:/GTS%20Management/docs/reports/img/preview-ar-desktop.png)
- [French Mobile (360px)](file:///f:/GTS%20Management/docs/reports/img/preview-fr-mobile-360.png)
- [Arabic RTL Mobile (360px)](file:///f:/GTS%20Management/docs/reports/img/preview-ar-mobile-360.png)
