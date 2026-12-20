import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { MatchApplicationRecord, MatchStudentRecord } from "./match-scoring";
import type { StudentIdentifierExtraction } from "./schemas";

async function queryStudentsByPassportTokens(
  admin: SupabaseClient<Database>,
  passportTokens: string[],
): Promise<MatchStudentRecord[]> {
  if (passportTokens.length === 0) return [];
  const { data } = await admin
    .from("students")
    .select("id, first_name, last_name, name_ar, passport_number")
    .in("passport_number", passportTokens)
    .limit(20);
  return (data ?? []).map((s) => ({
    id: s.id,
    firstName: s.first_name,
    lastName: s.last_name,
    nameAr: s.name_ar,
    passportNumber: s.passport_number,
  }));
}

async function queryStudentsByName(
  admin: SupabaseClient<Database>,
  extracted: StudentIdentifierExtraction,
): Promise<MatchStudentRecord[]> {
  const queries = [extracted.fullNameLatin, extracted.fullNameArabic].filter(
    (q): q is string => Boolean(q && q.trim().length >= 3),
  );
  if (queries.length === 0) return [];
  const map = new Map<string, MatchStudentRecord>();
  for (const q of queries) {
    const { data } = await admin.rpc("search_students", { p_tab: "all", p_q: q.trim(), p_page: 1, p_page_size: 20 });
    const ids = (((data as { items?: Array<{ id: string }> } | null)?.items) ?? []).map((r) => r.id);
    if (ids.length === 0) continue;
    const { data: rows } = await admin
      .from("students")
      .select("id, first_name, last_name, name_ar, passport_number")
      .in("id", ids);
    for (const s of rows ?? []) {
      map.set(s.id, { id: s.id, firstName: s.first_name, lastName: s.last_name, nameAr: s.name_ar, passportNumber: s.passport_number });
    }
  }
  return [...map.values()];
}

export async function queryCandidatePool(
  admin: SupabaseClient<Database>,
  extracted: StudentIdentifierExtraction,
  passportTokens: string[],
): Promise<{ students: MatchStudentRecord[]; applications: MatchApplicationRecord[] }> {
  const [byPass, byName] = await Promise.all([
    queryStudentsByPassportTokens(admin, passportTokens),
    queryStudentsByName(admin, extracted),
  ]);
  const map = new Map<string, MatchStudentRecord>();
  for (const s of [...byPass, ...byName]) map.set(s.id, s);
  const students = [...map.values()];
  if (students.length === 0) return { students: [], applications: [] };

  const { data: appRows } = await admin
    .from("applications")
    .select("id, student_id, universities!applications_university_id_fkey(name), university_programs(name)")
    .in("student_id", students.map((s) => s.id));
  const applications: MatchApplicationRecord[] = (appRows ?? []).map((a) => {
    const uni = a.universities as { name?: string } | null;
    const prog = a.university_programs as { name?: string } | null;
    return { id: a.id, studentId: a.student_id, universityName: uni?.name ?? "", programName: prog?.name ?? null };
  });
  return { students, applications };
}
