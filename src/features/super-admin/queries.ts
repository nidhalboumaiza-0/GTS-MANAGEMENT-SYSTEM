import "server-only";
import { requireSuperAdmin } from "@/lib/auth/super-admin";
import type { AppLocale } from "@/i18n/routing";
import { countByKey, pickLocalizedName, type LocalizedRef } from "./analytics-helpers";
import type { SuperAdminPersonRow, SuperAdminStudentRow } from "./types";

export async function getSuperAdminPeople(locale: AppLocale, role?: "admin" | "employee", agencyId?: string) {
  const { supabase } = await requireSuperAdmin({ locale });
  let query = supabase
    .from("profiles")
    .select("id, full_name, role, is_active, agency_id")
    .order("full_name", { ascending: true });
  if (role) query = query.eq("role", role);
  if (agencyId) query = query.eq("agency_id", agencyId);

  const [profRes, agRes, stuRes] = await Promise.all([
    query,
    supabase.from("agencies").select("id, name, primary_color").order("name", { ascending: true }),
    supabase.from("students").select("assigned_to"),
  ]);

  const agMap = new Map((agRes.data ?? []).map((a) => [a.id, a]));
  const assignedMap = countByKey((stuRes.data ?? []).map((s) => s.assigned_to).filter(Boolean) as string[]);

  const rows: SuperAdminPersonRow[] = (profRes.data ?? []).map((p) => ({
    id: p.id,
    fullName: p.full_name,
    role: p.role,
    isActive: p.is_active,
    agencyId: p.agency_id,
    agencyName: agMap.get(p.agency_id)?.name ?? "—",
    agencyColor: agMap.get(p.agency_id)?.primary_color ?? "#1d4ed8",
    assignedStudentsCount: assignedMap.get(p.id) ?? 0,
  }));
  return { rows, agencies: agRes.data ?? [] };
}

export async function getSuperAdminStudents(locale: AppLocale, agencyId?: string, q?: string) {
  const { supabase } = await requireSuperAdmin({ locale });
  let query = supabase
    .from("students")
    .select("id, first_name, last_name, status, agency_id, assigned_to, country_id, level_id, registered_on")
    .order("registered_on", { ascending: false })
    .limit(200);
  if (agencyId) query = query.eq("agency_id", agencyId);
  if (q?.trim()) {
    const term = q.trim().replace(/[%,()]/g, "");
    if (term) query = query.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%`);
  }

  const [stuRes, agRes, profRes, countriesRes, levelsRes, appsRes] = await Promise.all([
    query,
    supabase.from("agencies").select("id, name, primary_color").order("name", { ascending: true }),
    supabase.from("profiles").select("id, full_name"),
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("applications").select("student_id"),
  ]);

  const agMap = new Map((agRes.data ?? []).map((a) => [a.id, a]));
  const profMap = new Map((profRes.data ?? []).map((p) => [p.id, p.full_name]));
  const countryMap = new Map(((countriesRes.data ?? []) as LocalizedRef[]).map((c) => [c.id, c]));
  const levelMap = new Map(((levelsRes.data ?? []) as LocalizedRef[]).map((l) => [l.id, l]));
  const appsByStudent = countByKey((appsRes.data ?? []).map((a) => a.student_id));

  const rows: SuperAdminStudentRow[] = (stuRes.data ?? []).map((s) => ({
    id: s.id,
    firstName: s.first_name,
    lastName: s.last_name,
    status: s.status,
    agencyId: s.agency_id,
    agencyName: agMap.get(s.agency_id)?.name ?? "—",
    agencyColor: agMap.get(s.agency_id)?.primary_color ?? "#1d4ed8",
    assignedToName: s.assigned_to ? (profMap.get(s.assigned_to) ?? null) : null,
    countryCode: countryMap.get(s.country_id)?.code ?? null,
    countryName: pickLocalizedName(countryMap.get(s.country_id), locale),
    levelName: pickLocalizedName(levelMap.get(s.level_id), locale),
    applicationsCount: appsByStudent.get(s.id) ?? 0,
    registeredOn: s.registered_on,
  }));
  return { rows, agencies: agRes.data ?? [] };
}
