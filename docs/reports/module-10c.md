# Module 10C Report — Dark Mode

## 1. Summary

Added full **Light, Dark, and System** theme support (`feat: dark mode`) across GTS Management, updating `design-system/MASTER.md` ("Light and dark themes") and `docs/SPEC.md` (`A6`, Design tokens, Module 2, and Module 10C) in the same commit.

Built the deep-slate + desaturated Trust Blue `.dark` token layer strictly in `src/styles/tokens.css`, added per-user `profiles.theme` persistence (`light`, `dark`, `system` default) alongside the `NEXT_THEME` SSR cookie and synchronous blocking bootstrap script (`color-scheme` + `<meta name="theme-color">`, zero flash on initial paint), added the top-bar `ThemeSwitcher` (`Sun`, `Moon`, `Monitor` icons) next to `LanguageSwitcher` plus an inline segmented switch in the mobile user drawer, adapted the login/change-password brand panel and chart PNG exports to use tokens only, and verified contrast ratios and zero hard-coded colors automatically in unit, RLS, and Playwright tests.

## 2. Files Created, Changed, or Deleted, and Migrations Added

### Migration Added
- `supabase/migrations/20261218160000_profile_theme.sql`: Adds `profiles.theme text not null default 'system'` constrained to `'light' | 'dark' | 'system'`.

### Files Created
- `src/lib/theme/constants.ts`: Theme mode constants (`THEME_MODES`), `normalizeThemeMode`, `resolveSystemTheme`, `THEME_COOKIE_NAME`, and `THEME_BOOTSTRAP_SCRIPT`.
- `src/lib/theme/tokens-css.ts`: Reads and resolves `:root` and `.dark` CSS custom properties from `src/styles/tokens.css` (zero hex literals in TypeScript).
- `src/lib/theme/server.ts`: Server-only theme resolution (`getRequestThemePreference`, `getThemeViewportConfig`) honoring `profiles.theme` when signed in and `NEXT_THEME` cookie otherwise.
- `src/lib/theme/actions.ts`: `saveThemePreferenceAction` validating mode with Zod, writing `NEXT_THEME`, and persisting `profiles.theme` for the signed-in user.
- `src/components/layout/theme-provider.tsx`: Client `ThemeProvider` using external store synchronization (`useSyncExternalStore`) across soft auth navigations, system media listener, `meta[name="theme-color"]` syncing, and `html.theme-ready` post-mount smooth `150ms` transition guard.
- `src/components/layout/theme-switcher.tsx`: Popover `menu` switcher (top bar next to `LanguageSwitcher`) and `segmented` radio group (mobile user drawer footer) with `Sun`, `Moon`, and `Monitor` icons.
- `tests/unit/theme-and-contrast.test.ts`: Dynamic WCAG 2.1 relative-luminance contrast checks across both light and dark pairs parsed from `src/styles/tokens.css`, static source scan failing on hard-coded colors in `src/`, and preference helper unit tests.
- `tests/rls/profile-theme.test.ts`: Live Supabase RLS & constraint tests verifying active staff can update only their own `profiles.theme`, invalid values fail, and disabled/other staff cannot modify another profile's theme.
- `tests/e2e/dark-mode.spec.ts`: End-to-end verification across `login`, `dashboard`, `students`, `students/[id]`, `statistics`, and `CommandPalette` in `fr` and `ar` (RTL), `390px` mobile header/drawer parity, `profiles.theme` persistence on a fresh device, zero light-background leaks, and screenshot capture.
- `docs/reports/module-10c.md` + `docs/reports/screenshots/module-10c/*.png` (`9` screenshots).

### Files Modified
- `design-system/MASTER.md`: Updated mode to `Light and dark themes`; documented `.dark` palette primitives and WCAG AA contrast ratios.
- `docs/SPEC.md`: Removed `dark theme` from `A6`, updated Design tokens & Module 2, and added Module 10C specification.
- `src/styles/tokens.css`: Added dark primitives, `.dark` semantic + dark elevation shadow tokens + `--comp-brand-panel-*`, and exposed `--color-surface-muted`, `--color-brand-panel`, and `--color-brand-panel-foreground` in `@theme inline`.
- `src/app/globals.css`: Added `@custom-variant dark (&:where(.dark, .dark *));`, `html.dark { color-scheme: dark; }`, and `150ms ease-out` color-only transitions gated behind `html.theme-ready` and `prefers-reduced-motion`.
- `src/app/[locale]/layout.tsx`: Added `generateViewport` returning `themeColor` + `colorScheme`, injected synchronous `THEME_BOOTSTRAP_SCRIPT` in `<head>`, applied `.dark` / `data-theme-mode` server-side, and wrapped the tree in `<ThemeProvider>`.
- `src/components/layout/app-shell.tsx`, `src/app/[locale]/(app)/layout.tsx`: Placed `<ThemeSwitcher />` beside `<LanguageSwitcher />` in the header and `<ThemeSwitcher variant="segmented" className="lg:hidden" />` in the mobile drawer footer.
- `src/lib/auth/guards.ts`, `src/features/auth/actions.ts`: Included `profiles.theme` in `getStaffSession` and synced `NEXT_THEME` cookie on `loginAction`.
- `src/lib/supabase/database.types.ts`: Regenerated after pushing `20261218160000_profile_theme.sql`.
- `src/features/auth/components/auth-brand-panel.tsx`: Switched from `bg-primary`/`primary-foreground` to `bg-brand-panel`/`brand-panel-foreground` so the blue panel stays deep Trust Blue cleanly adapted in dark mode.
- `src/lib/charts/export-chart.ts`: Replaced `#ffffff` canvas fill with computed `--color-surface` token value.
- `src/components/charts/{area-chart.tsx,bar-chart.tsx}`: Added token-based `<Tooltip cursor>` styling readable on dark surfaces.
- `messages/{fr,en,ar}.json`: Added `themeSwitcher` keys (`label`, `modes.light`, `modes.dark`, `modes.system`).

*(No TypeScript/TSX file under `src/` excluding generated `src/lib/supabase/database.types.ts` exceeds 250 lines: `filesOver250: []`.)*

## 3. Commands Run

- `npx supabase db push --remote --yes`: Applied `20261218160000_profile_theme.sql` cleanly (`Finished supabase db push`).
- `npm run db:types`: Regenerated `src/lib/supabase/database.types.ts`.
- `npm run lint`: Passed (`eslint --max-warnings 0`, `0` errors, `0` warnings).
- `npm run typecheck`: Passed (`next typegen && tsc --noEmit`, `0` errors).
- `npm run test`: Passed (`38` files, `108/108` unit + RLS tests passed in `165.20s`).
- `npm run build`: Passed (`next build`, `84/84` routes compiled/generated cleanly with `0` Turbopack warnings).
- `npm run test:e2e`: Passed sequentially (`13/13` specs passed in `6.2m`, `workers: 1`, `0` skips).
- Bundle & hygiene verification:
  - `.next/static` scan for server secret names & values: `staticSecretLeaks: 0`.
  - Line-count scan across `src/**/*.{ts,tsx}` (excluding `database.types.ts`): `filesOver250: []`.
  - `npx tsx scripts/cleanup-test-accounts.ts`: Dry run showed `0` stray temporary accounts (`5` permanent demo employees kept).

## 4. "Done When" Checklist

| Criterion | Status | Evidence |
|---|---|---|
| Dark palette designed via `ui-ux-pro-max` and documented with ratios in `design-system/MASTER.md` | Done | `design-system/MASTER.md` updated (`Light and dark themes`, full dark palette + ratios table) |
| All semantic dark values under `.dark` in `src/styles/tokens.css`; zero hard-coded colors in `src/` | Done | `src/styles/tokens.css` (`.dark`), `src/app/globals.css` (`@custom-variant dark`), and static scan in `tests/unit/theme-and-contrast.test.ts` (`[]` violations) |
| `Light` / `Dark` / `System` switch in top bar next to language menu & mobile user menu, cookie + `profiles.theme`, no flash, `theme-color` + `color-scheme` | Done | `ThemeSwitcher` in `AppShell` + mobile footer, `generateViewport` + `THEME_BOOTSTRAP_SCRIPT` in `LocaleLayout`, `saveThemePreferenceAction`, `tests/rls/profile-theme.test.ts`, `tests/e2e/dark-mode.spec.ts` |
| Every screen covered (auth brand panel, shell, charts, tables, forms, dialogs, viewer, flags, avatars, dropzone, RTL) | Done | Visual & computed dark-mode audit in `tests/e2e/dark-mode.spec.ts` (`fr` & `ar` RTL) + `--color-surface-muted` fix in `tokens.css` + PNG export surface fix in `export-chart.ts` |
| Contrast unit tests compute WCAG AA luminance ratios dynamically on both themes | Done | `tests/unit/theme-and-contrast.test.ts` (`4.5:1` text/UI/chart pairs, `3.0:1` border-strong/ring pairs, light + dark) |
| `lint` (0 warnings), `typecheck`, `test`, `build`, `test:e2e` pass sequentially; no file > 300 lines | Done | All 5 checks passed (`0` warnings, `108/108` unit+RLS, `13/13` E2E specs, `filesOver250: []`) |

## 5. Skills Used

- `ui-ux-pro-max` (`color`, `style`, `ux`, `chart` domains via `python .agents/skills/ui-ux-pro-max/scripts/search.py`): Verified slate elevation principles (`surface` separation & subtle borders over heavy shadows), `prefers-reduced-motion` guard, and accessible high-contrast chart series criteria.

## 6. Differences from SPEC and Decisions Taken Alone

- **`useSyncExternalStore` sync across `/login` → `/dashboard` navigation:** E2E testing on a fresh mobile context revealed that `useState(initialMode)` inside `ThemeProvider` stayed on `"system"` across Next.js App Router's client soft redirect from `/login` to `/dashboard` after `loginAction` updated cookies/session. Switching `ThemeProvider` to read `clientMode ?? normalizedInitial` via `useSyncExternalStore` with an initial-prop ref effect fixed stale post-login theme state cleanly with zero ESLint `react-hooks` warnings and without remounting child trees.
- **Missing `--color-surface-muted` mapping discovered & fixed:** Components across charts, command palette, avatar, dropzone, and photo cropper already referenced `bg-surface-muted` while `tokens.css` only exposed `--color-surface-subtle`. Defining `--color-surface-muted: var(--semantic-surface-subtle)` in `@theme inline` ensured consistent surface contrast in both themes.
- **`--comp-brand-panel-bg` / `--comp-brand-panel-fg` tokens:** Added dedicated component tokens (`#1d4ed8` / `#ffffff` in light, `#172554` / `#e2e8f0` in dark) so the auth left brand panel remains deep Trust Blue on dark mode (`11.86:1` contrast) while filled UI buttons use `#0b1120` on `#60a5fa` (`7.41:1`).

## 7. Problems, Known Limits, and Open Questions

- No issues remaining. Recharts `<iframe src=...>` PDF preview documents depend on the browser's native PDF plugin appearance inside the iframe container while the surrounding modal frame, buttons, and borders follow theme tokens cleanly.

## 8. Manual Steps Required

- None. Migration `20261218160000_profile_theme.sql` is applied, database types are regenerated, and all checks pass.

## 9. How to Test It Yourself

1. Open `/fr/login` with your OS set to Dark or Light mode — `"System"` applies immediately before paint with zero flash.
2. Sign in and use the top-bar theme menu (`Thème` icon button next to `FR`) — or the segmented `Clair / Sombre / Système` control in the mobile menu drawer — to switch themes smoothly (`150 ms`), then sign in from another browser/incognito window to confirm your `profiles.theme` follows you.
3. Visit `/fr/dashboard`, `/fr/students`, a student file, `/fr/statistics`, press `/` for the Command Palette, and switch to `/ar/dashboard` to inspect RTL dark mode.

## 10. Visual Verification Screenshots (Light & Dark)

| Screen | Preview |
|---|---|
| Login (Light) | ![Login Light](./screenshots/module-10c/login-light.png) |
| Login (Dark) | ![Login Dark](./screenshots/module-10c/login-dark.png) |
| Dashboard (Light) | ![Dashboard Light](./screenshots/module-10c/dashboard-light.png) |
| Dashboard (Dark) | ![Dashboard Dark](./screenshots/module-10c/dashboard-dark.png) |
| Students List (Dark) | ![Students Dark](./screenshots/module-10c/students-dark.png) |
| Student Detail (Dark) | ![Student Detail Dark](./screenshots/module-10c/student-detail-dark.png) |
| Statistics (Dark) | ![Statistics Dark](./screenshots/module-10c/statistics-dark.png) |
| Command Palette (Dark) | ![Command Palette Dark](./screenshots/module-10c/palette-dark.png) |
| Arabic RTL Dashboard (Dark) | ![Arabic RTL Dark](./screenshots/module-10c/arabic-rtl-dark.png) |
