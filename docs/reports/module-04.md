# Module 4 Report: Authentication

## 1. Summary
Implemented staff authentication (`/[locale]/login`, `/[locale]/change-password`, logout), server-side `requireUser` and `requireAdmin` guards (`src/lib/auth/`), `Auth` Server Actions validated with Zod using `complete_password_change()`, forced first-login password change, non-interactive `scripts/create-admin.ts` documented in `README.md`, Next.js 16 `forbidden()` (`403`) refusal for employees accessing admin URLs, and fixed `proxy.ts` session-refresh ordering so expired access tokens are refreshed before `next-intl` constructs its response.

## 2. Files created, changed, or deleted, and migrations added
### Created
- Guards: `src/lib/auth/guards.ts`, `src/lib/auth/index.ts`
- Auth feature (`src/features/auth/`): `schemas.ts`, `actions.ts`, `index.ts`, `components/login-form.tsx`, `components/change-password-form.tsx`, `components/logout-button.tsx`
- Routes (`src/app/[locale]/`): `(auth)/login/page.tsx`, `(auth)/change-password/page.tsx`, `(app)/layout.tsx`, `(app)/page.tsx`, `(app)/admin/page.tsx`, `forbidden.tsx`
- Script: `scripts/create-admin.ts`
- Report: `docs/reports/module-04.md`

### Changed
- `next.config.ts`: Enabled `experimental: { authInterrupts: true }` for Next.js 16 `forbidden()` (`403`) support.
- `supabase/config.jsonc`: Set `auth.enable_signup: false` for local/config parity.
- `src/lib/supabase/proxy.ts` and `src/proxy.ts`: Refactored session refresh (`refreshSessionCookies`) to run before `handleI18nRouting`, ensuring refreshed tokens are present in `request.cookies` when `next-intl` builds `NextResponse.next({ request })` and copied onto `i18nResponse.cookies`.
- `src/components/layout/app-shell.tsx`: Added optional `sidebarFooter` slot for authenticated user info and `LogoutButton`.
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`: Added `auth.*`, `forbidden.*`, metadata, and home/admin check translations.
- `README.md`: Documented setup, `scripts/create-admin.ts`, and npm scripts.

### Deleted
- `src/app/[locale]/page.tsx` (replaced by `(app)/page.tsx`), `src/app/[locale]/(auth)/.gitkeep`, `src/app/[locale]/(app)/.gitkeep`, `src/lib/auth/.gitkeep`, `scripts/.gitkeep`.

### Migrations added in this cycle
- Module 3 review fixes applied and committed separately as `b3f22bf` (`Module 3: review fixes`): `supabase/migrations/20261217220000_module3_review_fixes.sql` (document file existence checks on status transitions, `guard_profile_update` + `complete_password_change()`, and allow-listed `log_activity()` replacing direct `INSERT` on `activity_log`).

## 3. Commands run and results
- Token/RTL/hex/arbitrary static scan (`src/components`, `src/features/auth`, `src/app`): **passed** (`SCAN_ISSUES=0`).
- `npm run lint` (`eslint`): **passed** (exit code `0`).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (exit code `0`).
- `npm run test` (`vitest run`): **passed** (exit code `0`; `3` test files, `12` tests passed — including `tests/rls/database-security.test.ts` `8/8`).
- `npm run build` (`next build`): **passed** (exit code `0`; routes `ƒ /[locale]`, `ƒ /[locale]/admin`, `ƒ /[locale]/change-password`, `ƒ /[locale]/dev/preview`, `ƒ /[locale]/login`).
- `npx --no-install supabase config diff --agent yes`: **ran** (exit code `0`; revealed 14 unrelated remote differences on `config.jsonc`, so `config push` was not executed to avoid altering remote pooler/MFA/OTP settings).
- End-to-end Playwright verification against production server (`npm run start -- --port 3002`, temporary users cleaned up afterward): **passed** (exit code `0`):
  - `CREATE_ADMIN_SCRIPT=OK` (`node scripts/create-admin.ts --email ... --name ...`)
  - `LOGIN_3_LOCALES_RTL_360=OK` (`/fr/login`, `/en/login`, `/ar/login` at `360×800`, `dir="rtl"` on `ar`, zero overflow)
  - `UNAUTH_REDIRECT=OK` (`/fr` -> `/fr/login`)
  - `FIRST_LOGIN_FORCED_CHANGE_PASSWORD=OK` (first login redirects to `/fr/change-password`; accessing `/fr` redirects back to `/fr/change-password`)
  - `PASSWORD_CHANGED_AND_HOME=OK` (clears `must_change_password` via `complete_password_change()`, lands on `/fr`)
  - `ADMIN_URL_ACCESS=OK` (`/fr/admin` returns `200` for admin)
  - `EXPIRED_SESSION_FIRST_REQUEST_REFRESH=OK` (mutated auth cookie with expired `access_token` JWT and past `expires_at` while keeping valid `refresh_token`; first request to `/fr` refreshed the session and returned `200` with user visible)
  - `LOGOUT=OK` (signs out and redirects to `/fr/login`)
  - `EMPLOYEE_ADMIN_REFUSED_403=OK` (employee opening `/fr/admin` received HTTP `403` and `"Accès refusé"`)
  - `DISABLED_ACCOUNT_BLOCKED=OK` (disabled/banned employee visiting `/fr` redirected to `/fr/login`)

## 4. "Done when" checklist
- [x] **Module 3 review fixes and their tests pass**: `20261217220000_module3_review_fixes.sql` pushed, types regenerated, `8/8` tests in `tests/rls/database-security.test.ts` pass, committed as `b3f22bf`.
- [x] **Employee opening an admin-only URL is refused**: Verified `/fr/admin` returns HTTP `403` (`forbidden()`) for employees.
- [x] **Disabled account cannot access anything**: Verified `getStaffSession()` + `requireUser()` rejects inactive/banned users (`is_active = false`), signs out, and redirects to `/[locale]/login`; RLS tests confirm `0` rows on all tables.
- [x] **First admin created by script and must change password at first login**: Verified `node scripts/create-admin.ts` creates auth user + `profiles` (`must_change_password = true`), prints temporary password once, and forces `/fr/change-password` on first login.
- [x] **Expired-session test passes**: Verified first request to `/fr` with an expired `access_token` refreshes via `proxy.ts` before `next-intl` snapshots `request.cookies` and renders `/fr` (`200`).
- [x] **`lint`, `typecheck`, `test`, and `build` pass**: All exited with code `0` after the final edit.

## 5. Skills used and for what
- `ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/SKILL.md`): Ran `"accessible authentication" --domain ux` (kept `autoComplete="email"` / `"current-password"` / `"new-password"`, allowed password-manager paste, accessible labels, and visible focus).
- `verification-before-completion` (`C:\Users\Nidhal\.gemini\config\skills\verification-before-completion\SKILL.md`): Executed full scan, `lint`, `typecheck`, `test`, `build`, and live Playwright auth/expiry tests after the final edit.

## 6. Differences from the SPEC and decisions taken
- **Proxy refresh ordering fix**: Moved Supabase `refreshSessionCookies(request)` before `handleI18nRouting(i18nRequest)` in `src/proxy.ts` because `next-intl`'s `NextResponse.next({ request })` snapshots incoming `request` headers when created; refreshing first ensures Server Components on the very first request after access-token expiry receive the refreshed cookie.
- **Public sign-up setting**: Updated `"enable_signup": false` in `supabase/config.jsonc` without running `supabase config push` because `supabase config diff` showed 14 unrelated remote differences (pooler sizes, MFA, OTP length, site URL). Provided exact Supabase Dashboard instructions below so only the sign-up toggle is changed remotely.
- Added minimal `/[locale]/admin` route (`src/app/[locale]/(app)/admin/page.tsx`) using `requireAdmin()` so admin-only URL refusal (`403`) can be verified end-to-end before Modules 5–6 build full admin screens.

## 7. Problems, known limits, and open questions
- `node scripts/create-admin.ts` runs natively on Node 26.13.1 without extra dependencies, printing a harmless `MODULE_TYPELESS_PACKAGE_JSON` warning because `package.json` does not set `"type": "module"`.
- In Server Components (`requireUser` on page render), Next.js does not allow mutating response cookies during render, so `safeSignOut` catches cookie-write restrictions while redirecting to `/[locale]/login` (and Server Actions/Route Handlers clear cookies directly).

## 8. Manual steps you must do
1. **Disable public sign-ups in the remote Supabase project (`qefnicuuhtnakbuiujuq`)**:
   - Open your Supabase Dashboard for project `qefnicuuhtnakbuiujuq`.
   - Go to **Authentication → Sign In / Providers** (or **Authentication → Settings** depending on sidebar layout) → **User Signups**.
   - Turn **OFF** **"Allow new users to sign up"** and save.
2. **Create your real initial director/admin account** when ready:
   ```powershell
   node scripts/create-admin.ts --email "your-email@agency.tn" --name "Your Name"
   ```
   Save the printed one-time temporary password, sign in at `http://localhost:3000/fr/login`, and change your password on `/fr/change-password`.

## 9. How you can test it yourself (PowerShell)
```powershell
npm run lint
npm run typecheck
npm run test
npm run build
node scripts/create-admin.ts --email "director@example.com" --name "Director"
npm run dev
```
Open `http://localhost:3000/fr`, verify unauthenticated access redirects to `/fr/login`, sign in with the printed temporary password, verify redirect to `/fr/change-password`, set a new password, confirm access to `/fr` and `/fr/admin`, and test `/ar/login` for RTL.
