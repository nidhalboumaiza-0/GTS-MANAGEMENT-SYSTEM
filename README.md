# GTS Management

**The internal platform of a Tunisian study-abroad agency.** It replaces paper files and scattered Excel sheets: every student, document, university application, fee, visa file and scholarship lives in one place, in French, English and Arabic.

> Status: **Phase 1 (base app) is complete**. Modules 0 to 12 are built, security-reviewed and tested. Phase 2 (AI) and Phase 3 (production) follow.

---

## Contents

- [Why this project](#why-this-project)
- [What the app does](#what-the-app-does)
- [Who uses it](#who-uses-it)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Quality rules](#quality-rules)
- [How we work](#how-we-work)
- [Roadmap](#roadmap)
- [Security](#security)

---

## Why this project

The agency sends Tunisian students to universities in **France, Germany, Italy, Spain, Portugal, Romania and Switzerland** (Licence, Master, Engineering, Doctorate). Before this app, every student was a paper folder: nobody knew at a glance which documents were missing, which university fees the agency had paid for whom, or which employee changed what.

GTS Management answers these questions in a few clicks:

- Which documents is this student still missing for their country and level?
- Where has this student applied, and what is the status of each application?
- How much has the agency paid, and how much does each student still owe, per currency?
- Who did what, and when?

## What the app does

| Area | Features |
|---|---|
| **Students** | Create, edit, archive; grouped by registration month; filters by country, month, level, employee, status, university, fees owed; a Registrations page with a month picker; duplicate detection by phone |
| **Search** | Global search (press `/`) by name, Arabic name, phone, email or passport number; ignores accents and normalises Arabic (أ إ آ → ا, ة → ه, ى → ي) |
| **Documents** | Checklist per country and level, upload PDF, JPG or PNG, statuses *missing → received → to translate → translated → validated / rejected*, one transcript per year, a document uploaded once is reused in every file |
| **Application, visa and scholarship files** | Each student has an application file, and optionally a visa file and scholarship files, each with its own checklist and progress |
| **Applications and fees** | Applications to universities (create a missing university or programme inline), status in one click; fees paid by the agency with a receipt; payments received from the student; balance per currency (TND with 3 decimals) |
| **University Explorer** | 411 universities across 7 countries, 35 fields of study, compare, favourites, visa page per country, scholarships per country and per university |
| **Application email passwords** | Stored encrypted (AES-256-GCM); any active employee can see and copy them in one click; every view is logged |
| **Dashboard** | Totals, charts (last 5 months), "needs attention" lists (missing or rejected documents, passports expiring, fees owed); every number opens the matching filtered list |
| **Activity log** | Every action is traced to its author, with before and after values; nobody can edit or delete it; CSV export for the admin |
| **Configuration** | Countries (with flags), levels, document types, requirements (copy them from one country or level to another), study fields, settings |
| **Languages** | French (default), English, Arabic with full right-to-left layout |

## Who uses it

| Role | Can do |
|---|---|
| **Admin** (agency director) | Everything: staff accounts, configuration, exports, full history of every employee and student |
| **Employee** | Sees all students; edits only the students assigned to them |
| **Student** | Does not log in yet; a student portal is planned for a later phase |

Public sign-up is disabled: only the admin creates staff accounts. A new employee must change the temporary password at first login.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) App Router, React Server Components, Server Actions, TypeScript strict |
| Database, auth, files | [Supabase](https://supabase.com): Postgres with Row Level Security, Auth, private Storage with signed URLs |
| UI | Tailwind CSS v4 with design tokens, shadcn/ui (Radix), Plus Jakarta Sans and IBM Plex Sans Arabic, lucide icons, SVG country flags |
| Forms and validation | react-hook-form and zod |
| Languages | next-intl (`fr`, `en`, `ar`) |
| Tests | Vitest (unit and live RLS tests), Playwright (end-to-end) |
| AI (Phase 2) | AI SDK with Claude (Anthropic Haiku & Sonnet) for emails and assistant, Groq Whisper for voice |

## Architecture

```mermaid
flowchart LR
    U[Staff browser<br/>FR / EN / AR] -->|pages, server actions| N[Next.js 16 on Vercel<br/>proxy.ts, RSC, Server Actions]
    U -->|signed upload and download URLs| S[(Supabase Storage<br/>private bucket student-files)]
    N -->|user session, RLS applies| DB[(Supabase Postgres<br/>RLS + security definer helpers)]
    N -->|secret key, server only| DB
    DB --- L[activity_log<br/>append-only audit trail]
    N -. Phase 2 .-> G[Claude & Whisper models<br/>emails, assistant, voice, budget]
    M[Agency inbox<br/>forwarded student emails] -. Phase 2, daily 8:00 .-> N
```

Key principles:

- **The database protects the data**, not just the screens: every table has Row Level Security, and helper functions (`is_admin()`, `is_active_staff()`, `can_edit_student()`) decide who can read or change what.
- **Files never pass through the server**: the browser uploads and downloads directly with short-lived signed URLs. Paths are `{student_id}/{student_document_id}/{uuid}.{ext}`.
- **Every change is a migration** in `supabase/migrations/`; the database is never edited by hand.
- **Feature folders** in `src/features/`; a feature is used by others only through its `index.ts`.

## Project structure

```text
.
├── AGENTS.md                  # Rules every AI coding agent must follow (read first)
├── docs/
│   ├── SPEC.md                # The full plan: product rules, data model, every module prompt
│   └── reports/               # One report per module: what was done, tests, decisions
├── messages/                  # Translations: fr.json, en.json, ar.json
├── scripts/                   # create-admin, university and visa/scholarship imports, test cleanup
├── supabase/
│   ├── migrations/            # Database schema, RLS policies, triggers, functions
│   └── data/                  # Source research data (universities, visas, scholarships); never edit
├── src/
│   ├── app/[locale]/          # Pages (auth, students, universities, dashboard, config, staff, activity)
│   ├── components/            # Shared UI (shadcn/ui, layout, charts, flags)
│   ├── features/              # students, documents, applications, universities, visa-scholarships,
│   │                          # credentials, dashboard, activity, staff, config, auth, ...
│   ├── lib/                   # Supabase clients, crypto, helpers
│   ├── styles/tokens.css      # Design tokens (colors, spacing, radius, type scale)
│   └── proxy.ts               # Locale routing and session refresh
└── tests/                     # unit/, rls/, e2e/
```

## Getting started

### Requirements

- Node.js 22.18 or newer (runs the `.ts` scripts directly) and npm
- A Supabase project (the free plan is enough for development)
- The Supabase CLI is used through `npx`; no Docker needed

### 1. Install

```powershell
git clone https://github.com/nidhalboumaiza-0/GTS-MANAGEMENT-SYSTEM.git
cd GTS-MANAGEMENT-SYSTEM
npm install
```

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill it in. **Never commit `.env.local` and never share its values in a chat.**

| Variable | Used for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser and server access with the user's session |
| `SUPABASE_SECRET_KEY` | Server-only admin tasks (creating staff accounts, imports) |
| `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD` | Linking the Supabase CLI and pushing migrations |
| `CREDENTIALS_ENCRYPTION_KEY` | Base64 32-byte key encrypting application email passwords; keep a safe copy, losing it makes saved passwords unreadable |
| `ANTHROPIC_API_KEY` | Anthropic API key for Phase 2 Claude features (optional; when empty, the app runs normally and AI features show "not configured") |
| `AI_FAST_MODEL`, `AI_STRONG_MODEL` | Claude model IDs selected purely via env variables (fast: Claude Haiku 5.5; strong: Claude Sonnet 5.5) |
| `GROQ_API_KEY`, `GROQ_STT_MODEL` | Groq API key and Whisper model ID used strictly for voice transcription (`whisper-large-v3-turbo`) |
| `INBOX_*`, `CRON_SECRET` | Phase 2 email sync (empty until Module 14+) |

### Claude models, capabilities & official pricing (checked 2026-12-18)

Checked against the official [Anthropic Claude API pricing](https://claude.com/pricing) & capabilities docs (`2026-12-18`):

| Role (`env` variable) | Model family / ID | Input ($ / MTok) | Output ($ / MTok) | Cache write 5m ($ / MTok) | Cache read ($ / MTok) | Capabilities |
|---|---|---|---|---|---|---|
| `AI_FAST_MODEL` | Claude Haiku 5.5 (`claude-haiku-5-5`, ≤ 100K) | $0.10 | $0.50 | $0.125 | $0.01 | Tool use, native structured output, PDF & image input, prompt caching |
| `AI_FAST_MODEL` (> 100K) | Claude Haiku 5.5 (`claude-haiku-5-5`, > 100K) | $0.50 | $2.50 | $0.625 | $0.05 | Same as above |
| `AI_STRONG_MODEL` | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | $2.00 | $10.00 | $2.50 | $0.10 | Tool use, native structured output, PDF & image input, prompt caching |
| `GROQ_STT_MODEL` (Groq voice only) | `whisper-large-v3-turbo` (`$0.04/hr`), `whisper-large-v3` (`$0.111/hr`) | $0.04 / hr (10 s min) | N/A | N/A | N/A | Checked **2026-12-25** on `console.groq.com`: max 100 MB (app caps at 3 MB / 60 s), `webm`/`mp4`/`m4a`/`ogg`/`wav`/`flac`, 99+ languages. **Data retention:** Groq does not retain audio/text for inference by default and never trains on customer data; up to 30-day diagnostic log exception for reliability/abuse unless **Zero Data Retention (ZDR)** is toggled on in the Groq Console. |

Notes:
- Previous generation rates (`claude-haiku-4-5`: $1 / $5 / $0.10 cache read; `claude-sonnet-4-5`: $3 / $15 / $0.30 cache read) remain supported in `src/lib/ai/pricing.ts` if selected by env var.
- Stable system prompts are sent first with Anthropic ephemeral `cacheControl` so cache reads apply before user content. Monthly spend is capped by `ai_monthly_budget_usd` (`/config/settings`), warning admins at 80% and pausing AI at 100% until raised.
- Financial documents (`is_sensitive = true`), fee receipts, restricted emails, photos, and application email passwords are blocked at `src/lib/ai/sensitive-guard.ts` and never sent to any model.

Generate the encryption key without displaying it:

```powershell
node -e "const fs=require('fs');const k=require('crypto').randomBytes(32).toString('base64');const p='.env.local';fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace(/^CREDENTIALS_ENCRYPTION_KEY=.*$/m,'CREDENTIALS_ENCRYPTION_KEY='+k));console.log('key created')"
```

### 3. Database

```powershell
npx supabase link --project-ref <your-project-ref>
npx supabase migration list --remote
npx supabase db push --remote
npm run db:types
```

Always check the `Target:` line before confirming any `--remote` command (without `--remote`, the Supabase CLI targets a local database).

### 4. Reference data

```powershell
node scripts/import-universities.ts
node scripts/import-visa-scholarships.ts
```

Both imports are idempotent: running them twice changes nothing.

### 5. First admin

```powershell
node scripts/create-admin.ts --email "admin@agency.tn" --name "Agency Director"
```

It prints a one-time temporary password. Sign in at `/fr/login`; you will be asked to choose your own password.

### 6. Run

```powershell
npm run dev
```

Open [http://localhost:3000/fr](http://localhost:3000/fr) (`/en` for English, `/ar` for Arabic).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build and server |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm run typecheck` | Next.js type generation and `tsc --noEmit` |
| `npm run test` | Vitest unit tests and live RLS tests (they create and delete their own test users) |
| `npm run test:e2e` | Playwright end-to-end tests, run one at a time because they share the cloud database |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` |
| `node scripts/fake-data.ts` | Seed 40 tagged (`[demo]`) synthetic Tunisian demo students (`--count 500` for speed tests, `--clean` to remove all tagged rows/files, `--clean-perf` to remove only the performance batch) |
| `node scripts/cleanup-test-accounts.ts` | List leftover test accounts; add `--confirm` to remove them |

## Quality rules

The full list is in [`AGENTS.md`](AGENTS.md). The most important:

- **Small files**: about 200 lines, never more than 300 (ESLint enforced); functions under 50 lines.
- **Zero lint warnings**, TypeScript strict, every check green before a commit.
- **Every text in three languages**, right-to-left layout for Arabic, WCAG AA contrast, keyboard friendly.
- **Fewest clicks**: sensible defaults, prefill, inline creation, never ask for something the app already knows.
- **Everything is reachable from anywhere**: every number, month and name is a link to its detail or filtered list.
- **Design tokens only**: no hard-coded colors or sizes; UI built with the ui-ux-pro-max skill.

## How we work

The app is built **module by module** from [`docs/SPEC.md`](docs/SPEC.md):

1. An AI coding agent (Antigravity) builds one module from its prompt in the plan, following `AGENTS.md`.
2. It runs lint, typecheck, unit and RLS tests, build and end-to-end tests, then writes `docs/reports/module-XX.md` and commits.
3. The module is reviewed (code, migrations, security, tests). It is approved, or fixes are sent before the next module starts.

To contribute: read `AGENTS.md`, then the module you work on in `docs/SPEC.md`; make sure every check passes; one commit per module or fix, with a clear message.

## Roadmap

**Phase 1: base app (free tools)**

| Module | | Module | |
|---|---|---|---|
| 0. Project setup | ✅ | 8B. University catalog and Explorer | ✅ |
| 1. Languages and RTL | ✅ | 8C. Applications and fees | ✅ |
| 2. Design system and UI kit | ✅ | 8D. Visa and scholarship files | ✅ |
| 3. Database and security | ✅ | 9. Search, filters, monthly groups | ✅ |
| 4. Authentication | ✅ | 10. Dashboard and exports | ✅ |
| 5. Staff management and audit trail | ✅ | 11. Application email passwords | ✅ |
| 6. Agency configuration | ✅ | 12. Full testing and polish | ✅ |
| 7. Students | ✅ | | |
| 8. Documents and checklists | ✅ | 13. AI foundation (`src/lib/ai/`, `ai_usage`, guard) | ✅ |
| 10B/10C. Photo, stats, palette, dark mode | ✅ | 13B. Claude models and AI budget | ✅ |

**Phase 2: AI (free tier for testing).** A daily 8:00 summary of student emails forwarded to one agency inbox, grouped per student; an assistant side panel with memory that can draft email replies; voice input; AI help to complete the university catalog. Financial documents are never sent to any AI.

**Phase 3: production.** Separate Supabase project (EU region) and paid plans (Vercel Pro, Supabase Pro), backups, monitoring.

## Security

- Row Level Security on every table and Storage policy; RLS behaviour is covered by live tests.
- Secrets live only in `.env.local` (and in the hosting provider's settings in production); the secret key and the encryption key never reach the browser.
- Passport numbers are masked in logs and exports; application email passwords are encrypted at rest.
- The activity log is append-only, even for the admin.
- **Email attachment AI rule (owner decision, 2026-12-20):** the AI may read financial attachments (invoices, fee requests, payment instructions) when they are sent by a university, consulate, Campus France or other organisation. It must never read bank statements, IDs, passports or anything sent by the student or from a personal mailbox. Full IBANs are masked (last 4 characters only) in notifications and the daily digest.
- Only fake data is used in development and tests. **Never put real student documents in this repository or in an issue.**

Found a security problem? Tell the maintainer privately rather than opening a public issue.

---

Maintained by **Nidhal Boumaiza**. Proprietary project of the agency, all rights reserved.
