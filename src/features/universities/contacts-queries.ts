import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import type { UniversityContactItem } from "./catalog-types";

export async function getUniversityContacts(universityId: string): Promise<UniversityContactItem[]> {
  const session = await requireUser();
  const { data } = await session.supabase
    .from("university_contacts")
    .select(
      "id, university_id, office, person_name, role, email, phone, email_domain, first_seen_at, last_seen_at, times_seen, source_email_id, created_by_ai, is_active",
    )
    .eq("university_id", universityId)
    .eq("is_active", true)
    .order("last_seen_at", { ascending: false });

  return (data ?? []).map((c) => ({
    id: c.id,
    universityId: c.university_id,
    office: c.office,
    personName: c.person_name,
    role: c.role,
    email: c.email,
    phone: c.phone,
    emailDomain: c.email_domain,
    firstSeenAt: c.first_seen_at,
    lastSeenAt: c.last_seen_at,
    timesSeen: c.times_seen,
    sourceEmailId: c.source_email_id,
    sourceEmailStudentId: null,
    aiChangeId: null,
    canUndoAi: false,
    createdByAi: c.created_by_ai,
    isActive: c.is_active,
  }));
}

async function loadContactLinkMaps(
  session: StaffSession,
  rows: Array<{ id: string; source_email_id: string | null; created_by_ai: boolean; is_active: boolean }>,
) {
  const isAdmin = session.profile.role === "admin";
  const emailIds = [...new Set(rows.map((r) => r.source_email_id).filter((v): v is string => Boolean(v)))];
  const aiIds = rows.filter((r) => r.created_by_ai && r.is_active).map((r) => r.id);

  const [emailsRes, changesRes] = await Promise.all([
    emailIds.length > 0 ? session.supabase.from("emails").select("id, student_id").in("id", emailIds) : Promise.resolve({ data: [] }),
    aiIds.length > 0
      ? session.supabase.from("email_ai_changes").select("id, entity_id, student_id").eq("entity", "university_contacts").in("entity_id", aiIds).is("undone_at", null)
      : Promise.resolve({ data: [] }),
  ]);

  const studentIds = [...new Set((changesRes.data ?? []).map((c) => c.student_id).filter((v): v is string => Boolean(v)))];
  const stuAssigns =
    !isAdmin && studentIds.length > 0
      ? (await session.supabase.from("students").select("id, assigned_to").in("id", studentIds)).data ?? []
      : [];

  return {
    isAdmin,
    emailStudentMap: new Map((emailsRes.data ?? []).map((e) => [e.id, e.student_id])),
    aiChangeMap: new Map((changesRes.data ?? []).map((c) => [c.entity_id, { id: c.id, studentId: c.student_id }])),
    editableStudents: new Set(stuAssigns.filter((s) => s.assigned_to === null || s.assigned_to === session.user.id).map((s) => s.id)),
  };
}

export async function getUniversityContactsForDetail(
  locale: AppLocale,
  universityId: string,
): Promise<UniversityContactItem[]> {
  const session = await requireUser({ locale });
  let query = session.supabase
    .from("university_contacts")
    .select(
      "id, university_id, office, person_name, role, email, phone, email_domain, first_seen_at, last_seen_at, times_seen, source_email_id, created_by_ai, is_active",
    )
    .eq("university_id", universityId)
    .order("is_active", { ascending: false })
    .order("last_seen_at", { ascending: false });

  if (session.profile.role !== "admin") query = query.eq("is_active", true);
  const { data: rows } = await query;
  if (!rows || rows.length === 0) return [];

  const { isAdmin, emailStudentMap, aiChangeMap, editableStudents } = await loadContactLinkMaps(session, rows);
  return rows.map((c) => {
    const aiChange = aiChangeMap.get(c.id);
    return {
      id: c.id,
      universityId: c.university_id,
      office: c.office,
      personName: c.person_name,
      role: c.role,
      email: c.email,
      phone: c.phone,
      emailDomain: c.email_domain,
      firstSeenAt: c.first_seen_at,
      lastSeenAt: c.last_seen_at,
      timesSeen: c.times_seen,
      sourceEmailId: c.source_email_id,
      sourceEmailStudentId: c.source_email_id ? (emailStudentMap.get(c.source_email_id) ?? null) : null,
      aiChangeId: aiChange?.id ?? null,
      canUndoAi: Boolean(aiChange && (isAdmin || (aiChange.studentId && editableStudents.has(aiChange.studentId)))),
      createdByAi: c.created_by_ai,
      isActive: c.is_active,
    };
  });
}
