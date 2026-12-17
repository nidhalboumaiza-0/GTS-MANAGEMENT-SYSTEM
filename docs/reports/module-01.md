# Module 1 Report: Languages and RTL

## 1. Summary
Configured `next-intl` (`4.17.4`) with `fr` (default), `en`, and `ar` locale routing integrated with Supabase session refresh in `src/proxy.ts`, keeping `/api` routes and static assets outside locale routing. Moved the root layout and temporary verification page under `src/app/[locale]/`, wired `<html lang dir>` and Radix `DirectionProvider`, added translated metadata, built a cookie-backed `LanguageSwitcher`, populated `messages/{fr,en,ar}.json` with identical keys, and added a unit test that fails whenever any key is missing in one language.

## 2. Files created, changed, or deleted, and migrations added
### Created
- `src/i18n/routing.ts`: `defineRouting` with `locales: ["fr", "en", "ar"]`, `defaultLocale: "fr"`, `localePrefix: "always"`, and `NEXT_LOCALE` cookie settings.
- `src/i18n/request.ts`: `getRequestConfig` validating `requestLocale` with `hasLocale` and loading `messages/${locale}.json`.
- `src/i18n/navigation.ts`: `createNavigation(routing)` exporting localized `Link`, `redirect`, `usePathname`, `useRouter`, `getPathname`.
- `src/components/layout/direction-provider.tsx`: Client wrapper providing `Direction.DirectionProvider` from `radix-ui`.
- `src/components/layout/language-switcher.tsx`: Client language switcher persisting `NEXT_LOCALE` cookie and navigating with `useRouter().replace`.
- `src/app/[locale]/layout.tsx`: Locale validation (`notFound()`), translated `generateMetadata`, `<html lang dir>`, `NextIntlClientProvider`, and `DirectionProvider`.
- `src/app/[locale]/page.tsx`: Temporary trilingual page showing active direction (`LTR`/`RTL`), `LanguageSwitcher`, and server-side Supabase connection status (`getClaims()` + `/auth/v1/health`).
- `tests/unit/messages.test.ts`: Parity test ensuring `fr.json`, `en.json`, and `ar.json` contain identical non-empty keys and failing when a key is missing.
- `docs/reports/module-01.md`: This report.

### Changed
- `next.config.ts`: Wrapped `nextConfig` with `createNextIntlPlugin("./src/i18n/request.ts")`.
- `src/lib/supabase/proxy.ts`: Updated `updateSession(request, response?)` to attach refreshed Supabase cookies onto an existing `next-intl` `NextResponse` without overwriting routing headers/redirects.
- `src/proxy.ts`: Combined `next-intl` middleware and `updateSession`, keeping `/api/*` and static files out of locale routing, and defaulting `/` to `/fr` when no `NEXT_LOCALE` cookie is set.
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`: Populated matching translation keys across all three languages.

### Deleted
- `src/app/layout.tsx`, `src/app/page.tsx` (moved under `src/app/[locale]/`).
- `src/i18n/.gitkeep`, `src/components/layout/.gitkeep` (replaced by real files).

### Migrations added
- None (Module 1).

## 3. Commands run and results
- `npm run lint` (`eslint`): **passed** (exit code 0).
- `npm run typecheck` (`next typegen && tsc --noEmit`): **passed** (exit code 0).
- `npm run test` (`vitest run`): **passed** (exit code 0; 2 test files, 4 tests passed).
- Missing-key failure test (temporarily removed `home.subtitle` from `messages/ar.json`, ran `npm run test`, then restored `messages/ar.json`): **verified** (`MISSING_KEY_TEST_EXIT=1`, reported `expected { ar: [ 'home.subtitle' ] } to deeply equal {}`).
- `npm run build` (`next build`): **passed** (exit code 0; `ƒ /[locale]`, `○ /_not-found`, `ƒ Proxy (Middleware)`).
- `npm run test:e2e`: **not run** (E2E suite begins in Module 12; HTTP/HTML route checks ran directly against `npm run start`).
- Live server verification (`npm run start -- --port 3000` + `curl.exe`): **passed**:
  - `GET /` with `Accept-Language: en-US,en;q=0.9` (no cookie): `307`, `location: /fr` (`ROOT_REDIRECT=location: /fr`)
  - `GET /` with `Cookie: NEXT_LOCALE=ar`: `307`, `location: /ar` (`COOKIE_AR_REDIRECT=location: /ar`)
  - `GET /api/nonexistent`: `404` (`API_STATUS=404`, not locale-prefixed)
  - `GET /fr`: `DIR=ltr`, `TITLE=GTS Management — Gestion des dossiers étudiants`, `SUPABASE_OK=True`
  - `GET /en`: `DIR=ltr`, `TITLE=GTS Management — Student File Management`, `SUPABASE_OK=True`
  - `GET /ar`: `DIR=rtl`, `TITLE=GTS Management — إدارة ملفات الطلبة`, `SUPABASE_OK=True`

## 4. "Done when" checklist
- [x] **`/fr`, `/en`, and `/ar` work**: Verified `200 OK` and translated titles/content for all three routes against the built server.
- [x] **`/` redirects to `/fr`**: Verified `GET /` returns `307` with `location: /fr` even when `Accept-Language: en-US,en;q=0.9` is sent and no cookie is set.
- [x] **Arabic is right-to-left**: Verified `/ar` renders `<html lang="ar" dir="rtl">` and passes `dir="rtl"` to `DirectionProvider` from `radix-ui`.
- [x] **The choice is remembered**: `LanguageSwitcher` writes `NEXT_LOCALE` (`max-age=31536000; samesite=lax`) and `next-intl` redirects `/` to `/ar` when `Cookie: NEXT_LOCALE=ar` is sent.
- [x] **Removing a key makes the test fail**: Verified `npm run test` exited with code `1` when `home.subtitle` was removed from `messages/ar.json`, and passed (`4/4`) once restored.
- [x] **`lint`, `typecheck`, `test`, and `build` pass**: All four commands exited with code `0` after the final code edit.

## 5. Skills used and for what
- `ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/SKILL.md`): Ran `--domain ux` queries (`"navigation"`, `"language"`, `"rtl"`) and `--stack nextjs` (`"internationalization"`); applied keyboard accessibility, visible focus, semantic tokens, logical CSS properties, and icon+text status presentation.
- `i18n-sync` (`C:\Users\Nidhal\.gemini\config\plugins\ecc\skills\i18n-sync\SKILL.md`): Followed JSON locale structure preservation, UI-context translations across `fr`/`en`/`ar`, and UTF-8 JSON validation without BOM.
- `verification-before-completion` (`C:\Users\Nidhal\.gemini\config\skills\verification-before-completion\SKILL.md`): Re-ran `lint`, `typecheck`, `test`, `build`, and live route checks after stripping a temporary BOM from `messages/ar.json`.

## 6. Differences from the SPEC and decisions taken
- In `src/proxy.ts`, when no `NEXT_LOCALE` cookie is present, `accept-language` is normalized to `routing.defaultLocale` (`fr`) on the request passed to `next-intl` middleware. Without this, browsers or test runners sending `Accept-Language: en-US` would redirect `/` to `/en` instead of `/fr`. Once the user selects a language (setting `NEXT_LOCALE`), `/` redirects to the remembered locale.
- Used `Direction.DirectionProvider` directly from the installed `radix-ui` package via `src/components/layout/direction-provider.tsx` instead of adding a new shadcn component dependency.

## 7. Problems, known limits, and open questions
- PowerShell `Set-Content -Encoding UTF8` temporarily added a UTF-8 BOM to `messages/ar.json` during the missing-key failure check, which caused Turbopack `next build` to reject the JSON; stripped the BOM via Node UTF-8 write and added a no-BOM check before re-running `build`.
- Client-side click switching in `LanguageSwitcher` was checked by code inspection + `Cookie: NEXT_LOCALE=ar` server redirect test; interactive browser E2E clicking will be covered in Module 12.

## 8. Manual steps you must do
- None for Module 1.

## 9. How you can test it yourself (PowerShell)
```powershell
npm run lint
npm run typecheck
npm run test
npm run build
npm run dev
```
Then open `http://localhost:3000` (redirects to `/fr`), switch between `Français`, `English`, and `العربية` (verifying RTL layout on `/ar`), and revisit `http://localhost:3000` to confirm the selected locale is remembered.
