const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/** Escapes a single CSV cell per RFC 4180 and blocks spreadsheet formula injection. */
export function sanitizeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  const str = String(raw);
  const safe = FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

/** Builds a UTF-8 with BOM CSV string so Excel opens Arabic and accented text cleanly. */
export function buildCsvDocument(headers: readonly string[], rows: ReadonlyArray<ReadonlyArray<unknown>>): string {
  const lines: string[] = [headers.map((h) => sanitizeCsvCell(h)).join(",")];
  for (const row of rows) {
    lines.push(row.map((cell) => sanitizeCsvCell(cell)).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
