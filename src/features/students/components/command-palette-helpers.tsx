import type { GlobalSearchUniversityHit } from "../search-actions";
import type { GlobalSearchStudentHit } from "../types";

export interface PalettePageItem {
  id: string;
  label: string;
  href: string;
  keywords: string;
}

export type PaletteFlatAction =
  | { kind: "student"; id: string; hit: GlobalSearchStudentHit }
  | { kind: "university"; id: string; hit: GlobalSearchUniversityHit }
  | { kind: "trainingCentre"; id: string; hit: GlobalSearchUniversityHit }
  | { kind: "page"; id: string; page: PalettePageItem }
  | { kind: "recentQuery"; id: string; query: string }
  | { kind: "viewAll"; id: string; query: string };

const RECENT_QUERIES_KEY = "gts_palette_recent_queries_v1";
const RECENT_STUDENTS_KEY = "gts_palette_recent_students_v1";
const MAX_RECENT = 5;

export function buildPalettePages(isAdmin: boolean, tNav: (key: string) => string): PalettePageItem[] {
  const common: PalettePageItem[] = [
    { id: "page-dashboard", label: tNav("dashboard"), href: "/dashboard", keywords: "dashboard tableau de bord لوحة التحكم" },
    { id: "page-statistics", label: tNav(isAdmin ? "statistics" : "myStatistics"), href: "/statistics", keywords: "statistics statistiques إحصائيات" },
    { id: "page-students", label: tNav("students"), href: "/students", keywords: "students etudiants طلبة" },
    { id: "page-registrations", label: tNav("registrations"), href: "/students/registrations", keywords: "registrations inscriptions التسجيلات" },
    { id: "page-universities", label: tNav("universities"), href: "/universities", keywords: "universities universites جامعات" },
    { id: "page-training-centres", label: tNav("trainingCentres"), href: "/training-centres", keywords: "training centres formation centres de formation مراكز التكوين تكوين مهني" },
  ];
  if (!isAdmin) return common;
  return [
    ...common,
    { id: "page-emails", label: tNav("emails"), href: "/emails", keywords: "emails inbox unmatched restricted courriels رسائل" },
    { id: "page-staff", label: tNav("staff"), href: "/staff", keywords: "staff equipe فريق" },
    { id: "page-activity", label: tNav("activity"), href: "/activity", keywords: "activity journal سجل" },
    { id: "page-config", label: tNav("config"), href: "/config", keywords: "config settings اعدادات" },
    { id: "page-inbox-sync", label: tNav("inboxSync"), href: "/config/inbox", keywords: "inbox sync imap gmail synchro مزامنة" },
    { id: "page-ai-usage", label: tNav("aiUsage"), href: "/config/ai-usage", keywords: "ai usage cost budget claude ia couts ميزانية" },
  ];
}

export function filterPalettePages(pages: PalettePageItem[], query: string): PalettePageItem[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return pages;
  return pages.filter((p) => p.label.toLocaleLowerCase().includes(q) || p.keywords.includes(q));
}

export function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lowerText = text.toLocaleLowerCase();
  const lowerQ = q.toLocaleLowerCase();
  const idx = lowerText.indexOf(lowerQ);
  if (idx < 0) return <>{text}</>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  return (
    <>
      {before}
      <mark className="rounded-sm bg-warning-bg px-0.5 text-foreground">{match}</mark>
      {after}
    </>
  );
}

export function loadRecentQueries(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_QUERIES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function saveRecentQuery(query: string): void {
  if (typeof window === "undefined") return;
  const trimmed = query.trim();
  if (!trimmed) return;
  const prev = loadRecentQueries().filter((item) => item.toLocaleLowerCase() !== trimmed.toLocaleLowerCase());
  try {
    window.localStorage.setItem(RECENT_QUERIES_KEY, JSON.stringify([trimmed, ...prev].slice(0, MAX_RECENT)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadRecentStudents(): GlobalSearchStudentHit[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STUDENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as GlobalSearchStudentHit[]).slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function saveRecentStudent(hit: GlobalSearchStudentHit): void {
  if (typeof window === "undefined") return;
  const prev = loadRecentStudents().filter((s) => s.id !== hit.id);
  try {
    window.localStorage.setItem(RECENT_STUDENTS_KEY, JSON.stringify([hit, ...prev].slice(0, MAX_RECENT)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}
