import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { callUntypedRpc } from "@/lib/supabase/rpc";
import type { MatchApplicationRecord, MatchStudentRecord } from "./match-scoring";
import type { StudentIdentifierExtraction } from "./schemas";

interface MatchStudentRow {
  id: string;
  first_name: string;
  last_name: string;
  name_ar: string | null;
  passport_number: string | null;
}

interface MatchRefRow {
  student_id: string;
  application_id: string | null;
  matched_ref: string;
}

export interface KnownReferenceMatch {
  studentId: string;
  applicationId: string | null;
  matchedRef: string;
}

function mapStudentRow(s: MatchStudentRow): MatchStudentRecord {
  return {
    id: s.id,
    firstName: s.first_name,
    lastName: s.last_name,
    nameAr: s.name_ar,
    passportNumber: s.passport_number,
  };
}

async function queryStudentsByPassportTokens(
  admin: SupabaseClient<Database>,
  passportTokens: string[],
): Promise<MatchStudentRecord[]> {
  if (passportTokens.length === 0) return [];
  const { data, error } = await callUntypedRpc<MatchStudentRow[]>(admin, "match_students_by_passport", {
    p_tokens: passportTokens,
    p_limit: 20,
  });
  if (error) throw new Error(`match_students_by_passport failed: ${error.message}`);
  return (data ?? []).map(mapStudentRow);
}

async function queryReferences(
  admin: SupabaseClient<Database>,
  refTokens: string[],
): Promise<{ refs: KnownReferenceMatch[]; students: MatchStudentRecord[] }> {
  const valid = refTokens.filter((t) => t.length >= 6 && /\d/.test(t));
  if (valid.length === 0) return { refs: [], students: [] };
  const { data, error } = await callUntypedRpc<MatchRefRow[]>(admin, "match_students_by_reference", {
    p_tokens: valid,
    p_limit: 20,
  });
  if (error) throw new Error(`match_students_by_reference failed: ${error.message}`);
  const refs: KnownReferenceMatch[] = (data ?? []).map((r) => ({
    studentId: r.student_id,
    applicationId: r.application_id,
    matchedRef: r.matched_ref,
  }));
  const ids = [...new Set(refs.map((r) => r.studentId))];
  if (ids.length === 0) return { refs, students: [] };
  const { data: stuRows, error: stuErr } = await admin
    .from("students")
    .select("id, first_name, last_name, name_ar, passport_number")
    .in("id", ids);
  if (stuErr) throw new Error(`students fetch for references failed: ${stuErr.message}`);
  return { refs, students: (stuRows ?? []).map(mapStudentRow) };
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
    const { data, error } = await callUntypedRpc<MatchStudentRow[]>(admin, "match_students_by_name", {
      p_name: q.trim(),
      p_limit: 20,
    });
    if (error) throw new Error(`match_students_by_name failed: ${error.message}`);
    for (const s of data ?? []) map.set(s.id, mapStudentRow(s));
  }
  return [...map.values()];
}

export async function queryCandidatePool(
  admin: SupabaseClient<Database>,
  extracted: StudentIdentifierExtraction,
  passportTokens: string[],
  refTokens: string[] = [],
): Promise<{
  students: MatchStudentRecord[];
  applications: MatchApplicationRecord[];
  referenceMatches: KnownReferenceMatch[];
}> {
  const [byPass, byRef, byName] = await Promise.all([
    queryStudentsByPassportTokens(admin, passportTokens),
    queryReferences(admin, refTokens),
    queryStudentsByName(admin, extracted),
  ]);
  const map = new Map<string, MatchStudentRecord>();
  for (const s of [...byPass, ...byRef.students, ...byName]) map.set(s.id, s);
  const students = [...map.values()];
  if (students.length === 0) return { students: [], applications: [], referenceMatches: [] };

  const { data: appRows, error: appErr } = await admin
    .from("applications")
    .select("id, student_id, universities!applications_university_id_fkey(name), university_programs(name)")
    .in("student_id", students.map((s) => s.id));
  if (appErr) throw new Error(`applications fetch for matching failed: ${appErr.message}`);

  const applications: MatchApplicationRecord[] = (appRows ?? []).map((a) => {
    const uni = a.universities as { name?: string } | null;
    const prog = a.university_programs as { name?: string } | null;
    return { id: a.id, studentId: a.student_id, universityName: uni?.name ?? "", programName: prog?.name ?? null };
  });
  return { students, applications, referenceMatches: byRef.refs };
}
