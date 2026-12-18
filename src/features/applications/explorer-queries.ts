import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { signStudentPhotoUrls } from "@/lib/supabase/photo-urls";
import { localeNameCol } from "./queries-helpers";
import type {
  ApplicationStatus,
  StartApplicationStudentOption,
  UniversityAgencyHistory,
} from "./types";

const uuidSchema = z.string().uuid();

async function fetchCountryAndLevelMaps(supabase: StaffSession["supabase"], locale: AppLocale) {
  const col = localeNameCol(locale);
  const [countriesRes, levelsRes] = await Promise.all([
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar").eq("is_active", true),
    supabase.from("levels").select("id, name_fr, name_en, name_ar").eq("is_active", true),
  ]);
  return {
    countryById: new Map((countriesRes.data ?? []).map((c) => [c.id, { code: c.code, name: c[col] }])),
    levelNameById: new Map((levelsRes.data ?? []).map((l) => [l.id, l[col]])),
  };
}

function buildAgencyHistoryResult(
  rows: Array<{ id: string; student_id: string; program_id: string | null; applied_on: string; status: string }>,
  students: Array<{ id: string; first_name: string; last_name: string; level_id: string; photo_path: string | null }>,
  progs: Array<{ id: string; name: string }>,
  levelNameById: Map<string, string>,
  photoUrlMap: Map<string, string>,
): UniversityAgencyHistory {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const progMap = new Map(progs.map((p) => [p.id, p.name]));
  const counts = { preparing: 0, submitted: 0, accepted: 0, refused: 0, withdrawn: 0 };
  const entries = rows.map((r) => {
    const st = r.status as ApplicationStatus;
    counts[st] += 1;
    const student = studentMap.get(r.student_id);
    return {
      applicationId: r.id,
      studentId: r.student_id,
      studentName: student ? `${student.first_name} ${student.last_name}`.trim() : "",
      photoUrl: student?.photo_path ? (photoUrlMap.get(student.photo_path) ?? null) : null,
      levelName: student ? (levelNameById.get(student.level_id) ?? "") : "",
      programName: r.program_id ? (progMap.get(r.program_id) ?? null) : null,
      appliedOn: r.applied_on,
      status: st,
    };
  });
  return {
    totalCount: rows.length,
    preparingCount: counts.preparing,
    submittedCount: counts.submitted,
    acceptedCount: counts.accepted,
    refusedCount: counts.refused,
    withdrawnCount: counts.withdrawn,
    entries,
  };
}

export async function getUniversityAgencyHistory(
  locale: AppLocale,
  universityId: string,
): Promise<UniversityAgencyHistory> {
  const session = await requireUser({ locale });
  const empty: UniversityAgencyHistory = { totalCount: 0, preparingCount: 0, submittedCount: 0, acceptedCount: 0, refusedCount: 0, withdrawnCount: 0, entries: [] };
  if (!uuidSchema.safeParse(universityId).success) return empty;

  const { data: rows } = await session.supabase
    .from("applications")
    .select("id, student_id, program_id, applied_on, status")
    .eq("university_id", universityId)
    .order("applied_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (!rows || rows.length === 0) return empty;

  const sIds = [...new Set(rows.map((r) => r.student_id))];
  const pIds = [...new Set(rows.map((r) => r.program_id).filter((x): x is string => Boolean(x)))];
  const [maps, studentsRes, progsRes] = await Promise.all([
    fetchCountryAndLevelMaps(session.supabase, locale),
    session.supabase.from("students").select("id, first_name, last_name, level_id, photo_path").in("id", sIds),
    pIds.length > 0 ? session.supabase.from("university_programs").select("id, name").in("id", pIds) : Promise.resolve({ data: [] }),
  ]);

  const photoUrlMap = await signStudentPhotoUrls(
    session.supabase,
    (studentsRes.data ?? []).map((s) => s.photo_path),
  );
  return buildAgencyHistoryResult(rows, studentsRes.data ?? [], progsRes.data ?? [], maps.levelNameById, photoUrlMap);
}

export async function getStartApplicationStudents(locale: AppLocale): Promise<StartApplicationStudentOption[]> {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const maps = await fetchCountryAndLevelMaps(session.supabase, locale);

  let query = session.supabase
    .from("students")
    .select("id, first_name, last_name, country_id, level_id")
    .neq("status", "archived")
    .order("first_name", { ascending: true })
    .order("last_name", { ascending: true })
    .limit(500);
  if (!isAdmin) query = query.eq("assigned_to", session.user.id);

  const { data } = await query;
  return (data ?? []).map((s) => {
    const c = maps.countryById.get(s.country_id);
    return {
      id: s.id,
      fullName: `${s.first_name} ${s.last_name}`.trim(),
      countryCode: c?.code ?? "",
      countryName: c?.name ?? "",
      levelName: maps.levelNameById.get(s.level_id) ?? "",
    };
  });
}
