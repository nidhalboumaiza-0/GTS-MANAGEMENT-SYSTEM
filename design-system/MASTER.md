# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** GTS Management
**Generated / Approved:** 2026-12-17
**Category:** Internal Admin / Education Services (Study Abroad Agency)
**Mode:** Light theme only (v1)

---

## Global Rules

### Style & Density
- **Style:** Minimalism & Swiss Style — crisp `1px` borders, quiet neutral surfaces, clear hierarchy, no decorative blur/glow, no emojis as structural icons.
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
| Info (Neutral Slate) | `#475569` | `--color-info` | `7.58:1` with `#FFFFFF`; subtle `#F1F5F9` / `#334155` (`9.45:1`) |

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
