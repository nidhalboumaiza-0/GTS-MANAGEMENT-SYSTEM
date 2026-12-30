import "server-only";
import { requireSuperAdmin } from "@/lib/auth/super-admin";
import type { AppLocale } from "@/i18n/routing";

export interface SuperAdminAgencySummary {
  id: string;
  slug: string;
  name: string;
  saasName: string;
  primaryColor: string;
  isActive: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  directorsCount: number;
  employeesCount: number;
  studentsCount: number;
}

export interface SuperAdminPersonRow {
  id: string;
  fullName: string;
  role: "admin" | "employee";
  isActive: boolean;
  agencyId: string;
  agencyName: string;
  agencyColor: string;
}

export interface SuperAdminStudentRow {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
  agencyId: string;
  agencyName: string;
  agencyColor: string;
  assignedToName: string | null;
  registeredOn: string;
}

export async function getSuperAdminOverview(locale: AppLocale) {
  const { supabase } = await requireSuperAdmin({ locale });
  const [agenciesRes, profilesRes, studentsRes] = await Promise.all([
    supabase.from("agencies").select("id, slug, name, saas_name, primary_color, is_active, onboarding_completed, created_at").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, agency_id, role, is_active"),
    supabase.from("students").select("id, agency_id"),
  ]);

  const agencies = agenciesRes.data ?? [];
  const profiles = profilesRes.data ?? [];
  const students = studentsRes.data ?? [];

  const dirByAgency = new Map<string, number>();
  const empByAgency = new Map<string, number>();
  for (const p of profiles) {
    if (p.role === "admin") dirByAgency.set(p.agency_id, (dirByAgency.get(p.agency_id) ?? 0) + 1);
    else empByAgency.set(p.agency_id, (empByAgency.get(p.agency_id) ?? 0) + 1);
  }
  const stuByAgency = new Map<string, number>();
  for (const s of students) stuByAgency.set(s.agency_id, (stuByAgency.get(s.agency_id) ?? 0) + 1);

  const agencySummaries: SuperAdminAgencySummary[] = agencies.map((a) => ({
    id: a.id,
    slug: a.slug,
    name: a.name,
    saasName: a.saas_name,
    primaryColor: a.primary_color,
    isActive: a.is_active,
    onboardingCompleted: a.onboarding_completed,
    createdAt: a.created_at,
    directorsCount: dirByAgency.get(a.id) ?? 0,
    employeesCount: empByAgency.get(a.id) ?? 0,
    studentsCount: stuByAgency.get(a.id) ?? 0,
  }));

  return {
    totals: {
      agencies: agencies.length,
      directors: profiles.filter((p) => p.role === "admin").length,
      employees: profiles.filter((p) => p.role === "employee").length,
      students: students.length,
    },
    agencies: agencySummaries,
  };
}

export async function getSuperAdminPeople(locale: AppLocale, role?: "admin" | "employee", agencyId?: string) {
  const { supabase } = await requireSuperAdmin({ locale });
  let query = supabase.from("profiles").select("id, full_name, role, is_active, agency_id").order("full_name", { ascending: true });
  if (role) query = query.eq("role", role);
  if (agencyId) query = query.eq("agency_id", agencyId);

  const [profRes, agRes] = await Promise.all([
    query,
    supabase.from("agencies").select("id, name, primary_color").order("name", { ascending: true }),
  ]);
  const agMap = new Map((agRes.data ?? []).map((a) => [a.id, a]));
  const rows: SuperAdminPersonRow[] = (profRes.data ?? []).map((p) => ({
    id: p.id,
    fullName: p.full_name,
    role: p.role,
    isActive: p.is_active,
    agencyId: p.agency_id,
    agencyName: agMap.get(p.agency_id)?.name ?? "—",
    agencyColor: agMap.get(p.agency_id)?.primary_color ?? "#1d4ed8",
  }));
  return { rows, agencies: agRes.data ?? [] };
}

export async function getSuperAdminStudents(locale: AppLocale, agencyId?: string, q?: string) {
  const { supabase } = await requireSuperAdmin({ locale });
  let query = supabase
    .from("students")
    .select("id, first_name, last_name, status, agency_id, assigned_to, registered_on")
    .order("registered_on", { ascending: false })
    .limit(200);
  if (agencyId) query = query.eq("agency_id", agencyId);
  if (q?.trim()) {
    const term = q.trim().replace(/[%,()]/g, "");
    if (term) query = query.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%`);
  }

  const [stuRes, agRes, profRes] = await Promise.all([
    query,
    supabase.from("agencies").select("id, name, primary_color").order("name", { ascending: true }),
    supabase.from("profiles").select("id, full_name"),
  ]);
  const agMap = new Map((agRes.data ?? []).map((a) => [a.id, a]));
  const profMap = new Map((profRes.data ?? []).map((p) => [p.id, p.full_name]));

  const rows: SuperAdminStudentRow[] = (stuRes.data ?? []).map((s) => ({
    id: s.id,
    firstName: s.first_name,
    lastName: s.last_name,
    status: s.status,
    agencyId: s.agency_id,
    agencyName: agMap.get(s.agency_id)?.name ?? "—",
    agencyColor: agMap.get(s.agency_id)?.primary_color ?? "#1d4ed8",
    assignedToName: s.assigned_to ? (profMap.get(s.assigned_to) ?? null) : null,
    registeredOn: s.registered_on,
  }));
  return { rows, agencies: agRes.data ?? [] };
}

export async function getSuperAdminAgencyDetail(locale: AppLocale, agencyId: string) {
  const { supabase } = await requireSuperAdmin({ locale });
  const [agRes, profRes, stuRes] = await Promise.all([
    supabase.from("agencies").select("id, slug, name, saas_name, primary_color, default_locale, is_active, onboarding_completed, created_at").eq("id", agencyId).maybeSingle(),
    supabase.from("profiles").select("id, full_name, role, is_active").eq("agency_id", agencyId).order("role", { ascending: true }).order("full_name", { ascending: true }),
    supabase.from("students").select("id, first_name, last_name, status, assigned_to, registered_on").eq("agency_id", agencyId).order("registered_on", { ascending: false }).limit(200),
  ]);
  if (!agRes.data) return null;
  const profiles = profRes.data ?? [];
  const profMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  return {
    agency: agRes.data,
    directors: profiles.filter((p) => p.role === "admin"),
    employees: profiles.filter((p) => p.role === "employee"),
    students: (stuRes.data ?? []).map((s) => ({
      ...s,
      assignedToName: s.assigned_to ? (profMap.get(s.assigned_to) ?? null) : null,
    })),
  };
}
