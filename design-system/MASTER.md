# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** GTS Management
**Generated / Approved:** 2026-12-17
**Category:** Internal Admin / Education Services (Study Abroad Agency)
**Mode:** Light and dark themes (User choice: `Light`, `Dark`, or `System` default)

---

## Global Rules

### Style & Density
- **Style:** Minimalism & Swiss Style — crisp `1px` borders, quiet neutral surfaces, clear hierarchy, no decorative blur/glow, no emojis as structural icons. In dark mode, elevation comes from lighter slate surfaces and subtle borders rather than heavy shadows.
- **Density:** `7/10` (comfortable operational density for non-technical staff, supporting dense data tables on desktop and touch-friendly uploads on mobile).
- **Touch targets:** Minimum `44px × 44px` (`2.75rem`) on mobile (`< 768px`) for all interactive controls; minimum `8px` (`0.5rem`) spacing between adjacent touch targets.
- **Direction & Layout:** Logical CSS properties only (`ms-`, `me-`, `ps-`, `pe-`, `start`, `end`, `text-start`). Full RTL mirroring for `ar`.

### Color Palette (WCAG AA Verified)

| Role | Hex | Token | Contrast Note |
|------|-----|-------|---------------|
| Background (Canvas) | `#F8FAFC` | `--color-background` | Page canvas |
| Surface (Card / Popover) | `#FFFFFF` | `--color-surface` | Elevated surface |
| Surface Subtle / Muted | `#F1F5F9` | `--color-muted` | Subtle container / hover surface |
| Text Primary | `#0F172A` | `--color-text` | `17.85:1` on `#FFFFFF`, `17.06:1` on `#F8FAFC` |
| Text Muted | `#475569` | `--color-text-muted` | `7.58:1` on `#FFFFFF`, `7.24:1` on `#F8FAFC` |
| Primary (Trust Blue) | `#1D4ED8` | `--color-primary` | `6.70:1` with `#FFFFFF` text |
| Primary Hover | `#1E40AF` | `--color-primary-hover` | `8.72:1` with `#FFFFFF` text |
| On Primary | `#FFFFFF` | `--color-primary-foreground` | Always white on primary blue |
| Primary Subtle | `#EFF6FF` | `--color-primary-subtle` | `6.16:1` with `#1D4ED8` text |
| Secondary | `#F1F5F9` | `--color-secondary` | `16.30:1` with `#0F172A` text |
| Border Subtle | `#E2E8F0` | `--color-border` | Card and layout dividers |
| Border Input / Interactive | `#7C8DA3` | `--color-border-strong` | `3.39:1` on `#FFFFFF` (WCAG 1.4.11 UI boundary) |
| Focus Ring | `#1D4ED8` | `--color-ring` | `6.70:1` on `#FFFFFF` (`2px` outline + offset) |
| Success (Green) | `#15803D` | `--color-success` | `5.02:1` with `#FFFFFF`; subtle `#DCFCE7` / `#166534` (`6.49:1`) |
| Warning (Amber) | `#B45309` | `--color-warning` | `5.02:1` with `#FFFFFF`; subtle `#FEF3C7` / `#92400E` (`6.37:1`) |
| Danger (Red) | `#DC2626` | `--color-danger` | `4.83:1` with `#FFFFFF`; subtle `#FEE2E2` / `#991B1B` (`6.80:1`) |
| Info (Cyan) | `#0E7490` | `--color-info` | White text on solid; subtle `#ECFEFF` / `#155E75` text, border `#A5F3FC` |

### Dark Palette & Primitives (`.dark`, WCAG AA Verified)

Deep slate surfaces avoid pure black (`#000000`), pair a slightly desaturated Trust Blue (`#60A5FA` primary with `#0B1120` ink on solid primary fills, and `#60A5FA` for links/active accents), and rely on lighter surfaces (`#131C2E`, `#1A2438`), borders (`#263247`, `#64748B`), and subdued shadows (`rgb(0 0 0 / 0.35)` to `0.50`) for visual hierarchy.

| Role | Hex | Token | Contrast Note |
|------|-----|-------|---------------|
| Background (Canvas) | `#0B1120` | `--color-background` | Deep slate canvas (`14.92:1` with `#E2E8F0`) |
| Surface (Card / Popover) | `#131C2E` | `--color-surface` | Elevated slate surface (`13.81:1` with `#E2E8F0`) |
| Surface Subtle / Muted | `#1A2438` | `--color-surface-subtle` | Nested surface / hover (`12.24:1` with `#E2E8F0`) |
| Text Primary | `#E2E8F0` | `--color-text` | `13.81:1` on `#131C2E` |
| Text Muted | `#94A3B8` | `--color-text-muted` | `6.64:1` on `#131C2E` |
| Primary (Trust Blue) | `#60A5FA` | `--color-primary` | `6.70:1` as text/icon on `#131C2E` |
| Primary Hover | `#93C5FD` | `--color-primary-hover` | Brightened hover state on dark surfaces |
| On Primary (Button Ink) | `#0B1120` | `--color-primary-foreground` | `7.41:1` on `#60A5FA` |
| Primary Subtle | `#172554` | `--color-primary-subtle` | `5.78:1` with `#60A5FA` text |
| Primary Border | `#1E3A8A` | `--color-primary-border` | Subtle Trust Blue border |
| Brand Panel (Auth) | `#172554` | `--color-brand-panel` | Deep blue panel with `#E2E8F0` text (`11.86:1`) |
| Secondary / Accent | `#1E293B` | `--color-secondary` | Hover `#273449`, foreground `#E2E8F0` |
| Border Subtle | `#263247` | `--color-border` | Crisp card and section dividers |
| Border Input / Interactive | `#64748B` | `--color-border-strong` | `3.58:1` on `#131C2E` (WCAG 1.4.11 UI boundary) |
| Focus Ring | `#60A5FA` | `--color-ring` | `6.70:1` on `#131C2E` (`2px` outline + offset) |
| Success (Green) | `#4ADE80` | `--color-success` | `10.81:1` with `#0B1120` ink; subtle `#052E16` / `#86EFAC` (`10.62:1`, border `#166534`) |
| Warning (Amber) | `#FBBF24` | `--color-warning` | `11.28:1` with `#0B1120` ink; subtle `#451A03` / `#FCD34D` (`10.39:1`, border `#92400E`) |
| Danger (Red) | `#F87171` | `--color-danger` | `6.81:1` with `#0B1120` ink; subtle `#450A0A` / `#FCA5A5` (`8.51:1`, border `#991B1B`) |
| Info (Cyan) | `#22D3EE` | `--color-info` | Subtle `#083344` / `#67E8F9` text, border `#155E75` |
| Chart Series 1–5 | `#60A5FA`, `#4ADE80`, `#FBBF24`, `#2DD4BF`, `#A5B4C8` | `--color-chart-1`..`5` | Every chart series `>= 6.70:1` on `#131C2E` |

### What each tone means

| Tone | Meaning | Examples |
|------|---------|----------|
| Success (green) | Good outcome, finished | Accepted, validated, paid |
| Warning (amber) | The agency has something to do | Documents requested, payment, deadline, interview, application being prepared |
| Danger (red) | Refused or broken | Refusal, rejected document |
| Info (cyan) | In progress, being followed | Submitted, open file, visa update |
| Neutral (plain tag) | A label, not a status | Counters, level, not started yet, withdrawn |

"Made by the AI" is never a coloured badge: use `AiMarker` (small sparkle and muted text).

### Reading layout (mailbox pattern)

List on one side, open item on the other from `xl`; below `xl` the item replaces the list. The open item starts with a full-width status band (type + date), then the subject, then titled sections separated by lines. No cards inside cards. Reading text is at most `max-w-prose` wide.

### Panel layout (visa, scholarships, applications, documents)

One panel per real thing (one visa, one scholarship, one application). From top to bottom, always in this order:

1. `StatusBand`: the status in words and icon, plus its key fact ("5 missing documents").
2. The subject: small line for country and organisation, then the name as the title, actions on the other side.
3. The facts: `DetailList` with quiet labels and stronger values.
4. The parts: `PaneSection`, or for documents one group per next step (to ask for, to check, to translate, done), each with one line that says what to do.

A document is a row, not a card. A file can be dropped anywhere on its row. Each group has at most one filled button per row.

> **Status rule:** Status colors stay strictly distinct from the primary blue (`#1D4ED8`). Status is always conveyed with **text + icon**, never color alone.

### Typography
- **Latin Font (`fr`, `en`):** `Plus Jakarta Sans` (`next/font/google`, weights `400`, `500`, `600`, `700`)
- **Arabic Font (`ar`):** `IBM Plex Sans Arabic` (`next/font/google`, weights `400`, `500`, `600`, `700`) — active whenever `<html lang="ar">`
- **Monospace:** `JetBrains Mono` / system monospace fallback for technical codes
- **Numerals:** `tabular-nums` for table metrics, progress counters, and dates

### Radius, Spacing & Motion
- **Radius:** `--radius-sm` `6px` (`0.375rem`), `--radius-md` `8px` (`0.5rem`), `--radius-lg` `12px` (`0.75rem`), `--radius-xl` `16px` (`1rem`), `--radius-full` `9999px`
- **Spacing Scale (`7/10` density):** `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `40px`, `48px`
- **Motion:** Explicit property transitions (`150ms`–`200ms`, ease-out), never `transition: all`; respect `prefers-reduced-motion`.

---

## Anti-Patterns
- Hardcoded hex/rgb values or arbitrary Tailwind brackets (`w-[327px]`) in components
- Inline `style` props for colors, spacing, sizes, or radii
- Physical directional utilities (`ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`)
- Color-only status badges without icon and label
- Emojis as UI icons (use `lucide-react` vector icons)
- Touch targets smaller than `44px` on mobile
