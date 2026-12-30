# Impeccable + UI/UX Pro Max Audit — Student Portal

Date: 2026-12-30  
Scope: All 8 student portal screens (`/portal/login`, `/portal`, `/portal/documents`, `/portal/applications`, `/portal/visa`, `/portal/payments`, `/portal/profile`, `/portal/account`) across desktop (`1440×900`), mobile (`390×844`), Arabic RTL, and settled light/dark themes.  
Account audited: **Aymen Khelifi** (`demo.student.portal@example.com`), 4 Italian applications, 1 Type D visa file, 1 scholarship file, 2 currency balances (`EUR` + `TND`), 29 documents across 3 files (27 non-sensitive visible in portal: `1 rejected`, `4 in_progress` incl. `2 to_translate` + `2 received`, `19 missing`, `3 validated`).  
Review mode: Single-context visual & code critique (no multi-agent panel).

## Before → After Diagnostics

| Check | Before (24 PNGs) | After (25 PNGs) |
|---|---|---|
| Horizontal overflow | `0 / 24` | `0 / 25` |
| Broken images | `0 / 24` | `0 / 25` |
| Page runtime errors | `0` | `0` |
| Small touch targets (`< 36px` height on `390px`) | `3` on every mobile route (`FR / EN / ع` pill at `32px`) | `0` on login/documents/applications/visa/payments/profile/account; final 1-line `min-h-9` patch applied to hero badge link on Home |

> Note on initial `01-login-dark-1440.png` before screenshot: the first capture snapped mid-150ms CSS color transition after injecting `.dark`. Re-capturing with the `gts_theme=dark` cookie (`01-login-dark-settled-check.png` and `after/01-login-dark-1440.png`) confirmed dark login renders cleanly (`#0b1120` slate, `#e2e8f0` heading).

## Impeccable Critique (Before → Fixed)

| # | Priority | Screen | Issue found in BEFORE screenshots | Fix applied |
|---|---|---|---|---|
| 1 | P1 | Home (`/portal`) | `Passeport` appeared 3 times in "Ce qu'il vous reste à faire" with no file-kind badge; rejected items were not prioritized first; React keys could collide. | Sorted `rejected` first, added `fileKind` badge (`Dossier` / `Visa` / `Bourse`) + status badge (`À corriger` / `Manquant`) on every row, surfaced red rejection callout at top with `dir="auto"`. |
| 2 | P1 | Home (`/portal`) | `QuickLinksStrip` showed cryptic `"✓"` / `"—"` and recycled bottom-bar abbreviation `"Univ."` / `"Visa"`, and stacked vertically on `390px` pushing the journey stepper below the fold. | Replaced with clear localized statuses (`En cours`, `Ouvert`, `À venir`, `Dont 1 à corriger`) + status-tinted icons, switched mobile to compact 3-column strip (`grid-cols-3`) so Journey sits inside the first mobile viewport. |
| 3 | P1 | Home (`/portal`) | Step `1. Dossier` looked unchecked/inactive even though Steps `2`–`4` were green checked. | Added explicit `inProgress` state (`border-primary-border bg-primary-subtle text-primary` + `Clock` icon + `"En cours"` label) for incomplete steps before completed steps. |
| 4 | P1 | Documents (`/portal/documents`) | Flat ungrouped list duplicated document names across files (`Passeport` ×3, `Bac` ×2, etc.) with no filter or file-kind label; status pills stacked underneath every title, doubling vertical height. | Added file-kind filter tabs (`Tout 27`, `Dossier 9`, `Visa 14`, `Bourse 4`), inline horizontal layout matching `Mon visa`, `fileKind` pill when viewing `Tout`, status-specific icons, and collapsible sections (`Masquer` / `Afficher`). |
| 5 | P1 | Visa (`/portal/visa`) | `"Étapes"` rendered as one unbroken paragraph wall of numbered text; long parenthetical title wrapped 5 lines on `390px`; `Frais indicatifs` lacked matching icon alignment. | Parsed numbered steps into circular numbered badges (`1`–`5`), split parenthetical detail into muted subtitle, added matching `Banknote` + `Clock` icons top-aligned, and added status icons inside document badges. |
| 6 | P1 | Shell / Mobile (`390px`) | `PortalLanguageSwitch` (`FR / EN / ع`) buttons were `32px` tall (`smallTargets: 3` on every mobile screen). | Raised mobile touch targets to `min-h-10 min-w-10 md:min-h-8 md:min-w-8`. |
| 7 | P2 | Student Login (`/portal/login`) | Split-screen blue brand panel still displayed staff-facing copy (`"411 universités, 7 pays"`, `"Tout est tracé"`). | Added optional `copy` prop to `AuthBrandPanel` / `AuthShell` and passed translated student-focused highlights (`"Documents à jour"`, `"Candidatures en direct"`, `"Visa & paiements clairs"`). |
| 8 | P2 | Applications (`/portal/applications`) | `Universitaly` card showed Italian flag followed by empty space (missing city); no summary pill bar; row card heights were not pinned. | Added country-name fallback via `Intl.DisplayNames`, summary pill strip (`4 candidatures · Acceptée 2 · Envoyée 1 · En préparation 1`), and `flex h-full flex-col` with `mt-auto` footer dates. |
| 9 | P2 | Payments (`/portal/payments`) | Currency cards lacked payoff progress visual cues. | Added per-currency `ProgressBar` (`59%` warning EUR, `100%` success TND) without mixing currencies, plus `shrink-0 tabular-nums`. |
| 10 | P2 | Profile (`/portal/profile`) | Arabic name `"أيمن الخليفي"` floated right-aligned instead of flush beneath `"Aymen Khelifi"`; contact box lacked visual separation. | Changed to `dir="auto" className="w-fit"`, added field icons (`Mail`, `Phone`, `MapPin`, `Lock`, `CalendarDays`), and inset contact box. |
| 11 | P2 | Account (`/portal/account`) | Desktop password card left unused horizontal whitespace; `"Me déconnecter partout"` lacked confirmation. | Added balanced 2-column desktop layout with live `Exigences de sécurité` checklist (`12+ chars`, `match`), full-width mobile buttons, and `ConfirmDialog` before global sign-out. |
| 12 | P2 | Home / Docs (AR RTL) | French rejection reason period wrapped to the left in RTL mode. | Added `dir="auto"` on rejection reason `<span>` in both `TodoDocRow` and `PortalDocRow`. |

## Demo Data & E2E Fixes

- **Seeded realistic mixed document statuses** for Aymen Khelifi in development DB (`qefnicuuhtnakbuiujuq`) using valid uploaded placeholder PDFs and proper state-machine transitions (`1 rejected` with student-visible reason, `2 to_translate`, `2 received`, `3 validated`, `21 missing`).
- **Fixed `tests/e2e/stage8-student-portal.spec.ts`** to scope `app_settings` reads/upserts to `GTS_AGENCY_ID` (`00000000-0000-4000-8000-000000000001`) so E2E never resets GTS's portal flag when multiple agencies exist.

## Files Changed

- `src/features/auth/components/auth-brand-panel.tsx`
- `src/features/auth/components/auth-shell.tsx`
- `src/app/[locale]/(portal)/portal/login/page.tsx`
- `src/features/student-portal/components/portal-shell.tsx`
- `src/features/student-portal/components/portal-home-view.tsx`
- `src/features/student-portal/components/portal-documents-view.tsx`
- `src/features/student-portal/components/portal-applications-view.tsx`
- `src/features/student-portal/components/portal-visa-view.tsx`
- `src/features/student-portal/components/portal-payments-view.tsx`
- `src/features/student-portal/components/portal-profile-view.tsx`
- `src/features/student-portal/components/portal-account-view.tsx`
- `messages/fr.json`, `messages/en.json`, `messages/ar.json`
- `tests/e2e/stage8-student-portal.spec.ts`
- `docs/reports/screenshots/impeccable-student-audit/{before,after}/*.png`

## Open Note

Two stray test agencies remain in the development DB (`zz-a-1798600786844` / `195a08d9-2d78-434e-850e-06d6fc4f432f` and `zz-b-1798600786844` / `6734aed9-f4a6-4120-aff7-194920b557eb`, 0 students each) because `guard_profile_update()` prevents deleting the last active admin of an agency via standard REST calls. They can be cleaned later in SQL inside a single transaction if desired.
