# GTS Management

Internal web platform for managing study-abroad student files (Next.js 16 App Router, TypeScript strict, Supabase, Tailwind CSS v4, `next-intl` in French, English, and Arabic RTL).

## Local Development

1. Copy `.env.example` to `.env.local` and fill in your Supabase development project credentials.
2. Install dependencies:
   ```powershell
   npm install
   ```
3. Start the development server:
   ```powershell
   npm run dev
   ```

## Create the First Admin Account

Public sign-up is disabled. Create the initial director/admin account locally using `SUPABASE_SECRET_KEY` from `.env.local`:

```powershell
node scripts/create-admin.ts --email "admin@agency.tn" --name "Agency Director"
```

The script creates the Supabase Auth user and `profiles` row (`role = 'admin'`, `must_change_password = true`) and prints a one-time temporary password. At first sign-in on `/fr/login`, the admin is redirected to `/fr/change-password` to set a personal password.

## Scripts

- `npm run lint` — ESLint
- `npm run typecheck` — `next typegen && tsc --noEmit`
- `npm run test` — Vitest unit and RLS tests
- `npm run test:e2e` — Playwright end-to-end tests
- `npm run build` — Production build
- `npm run db:types` — Regenerate `src/lib/supabase/database.types.ts` from linked Supabase project
