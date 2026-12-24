import type { ChatStatsCard, ChatStudentChoiceCard } from "./types";

function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

/**
 * B8: Builds a code-verified StatsMiniCard from SQL tool outputs.
 * Always displays sample size (n) and shows "not enough data" (NO percentage) when too_small/rate_too_small.
 */
function pickNumber(a: unknown, b: unknown): number | undefined {
  if (typeof a === "number") return a;
  return typeof b === "number" ? b : undefined;
}

function mapAgencyStatRow(item: unknown) {
  const row = asObj(item) ?? {};
  const label = String(row.label ?? row.group_label ?? row.name ?? "—");
  const n = pickNumber(row.total, row.n);
  const small = Boolean(row.too_small || row.rate_too_small);
  const rate = typeof row.acceptance_rate === "number"
    ? `${Math.round(row.acceptance_rate * 10) / 10}%`
    : `${String(row.accepted ?? 0)}/${String(row.decided ?? n ?? 0)}`;
  return { label, value: small ? "" : rate, sampleSize: n, tooSmall: small };
}

export function buildStatsCardFromToolResult(toolName: string, result: unknown): ChatStatsCard | null {
  const r = asObj(result);
  if (!r || r.error) return null;
  if (toolName === "agency_stats" && Array.isArray(r.rows)) {
    const rows = r.rows.slice(0, 8).map(mapAgencyStatRow);
    return rows.length > 0 ? { kind: "stats", title: "Agency statistics", rows } : null;
  }
  if (toolName === "refusal_patterns" && Array.isArray(r.patterns)) {
    const rows = r.patterns.slice(0, 8).map((item) => {
      const row = asObj(item) ?? {};
      const n = typeof row.count === "number" ? row.count : undefined;
      return { label: String(row.category ?? row.reason ?? "—"), value: String(n ?? 0), sampleSize: n, tooSmall: Boolean(row.too_small) };
    });
    return rows.length > 0 ? { kind: "stats", title: "Refusal patterns", rows } : null;
  }
  return null;
}

/**
 * B8: Builds clickable student choices card when `find_student` returns multiple matches.
 */
export function buildStudentChoicesCard(result: unknown): ChatStudentChoiceCard | null {
  const r = asObj(result);
  if (!r || !Array.isArray(r.candidates) || r.candidates.length < 2) return null;
  const choices = r.candidates.slice(0, 6).flatMap((item) => {
    const c = asObj(item);
    if (!c || typeof c.id !== "string") return [];
    const name = `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || String(c.full_name ?? "Student");
    return [{ id: c.id, label: name, href: `/students/${c.id}` }];
  });
  return choices.length >= 2 ? { kind: "student_choices", title: "Matching students", choices } : null;
}
