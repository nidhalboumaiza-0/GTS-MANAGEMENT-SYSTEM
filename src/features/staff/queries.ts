import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  StaffDetailData,
  StaffMember,
  StaffStudentSummary,
} from "./types";

const uuidSchema = z.string().uuid();

async function fetchAuthEmails(): Promise<Map<string, string>> {
  const adminClient = createAdminClient();
  const emailMap = new Map<string, string>();
  let page = 1;

  while (true) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error || !data?.users?.length) break;
    for (const u of data.users) {
      if (u.email) emailMap.set(u.id, u.email);
    }
    if (data.users.length < 1000) break;
    page += 1;
  }

  return emailMap;
}

function getLocaleNameColumn(locale: AppLocale) {
  if (locale === "fr") return "name_fr";
  if (locale === "ar") return "name_ar";
  return "name_en";
}

function buildNameMap(
  rows: Array<{ id: string; name_fr: string; name_en: string; name_ar: string }>,
  col: "name_fr" | "name_en" | "name_ar",
): Map<string, string> {
  return new Map(rows.map((r) => [r.id, r[col]]));
}

function mapStudentSummaries(
  rows: Array<{
    id: string;
    first_name: string;
    last_name: string;
    status: "open" | "completed" | "archived";
    registered_on: string;
    country_id: string;
    level_id: string;
  }>,
  countryMap: Map<string, { code: string; name: string }>,
  levelMap: Map<string, string>,
): StaffStudentSummary[] {
  return rows.map((s) => {
    const country = countryMap.get(s.country_id);
    return {
      id: s.id,
      fullName: `${s.first_name} ${s.last_name}`.trim(),
      status: s.status,
      countryCode: country?.code ?? "",
      countryName: country?.name ?? "",
      levelName: levelMap.get(s.level_id) ?? "",
      registeredOn: s.registered_on,
    };
  });
}

export async function getStaffList(locale: AppLocale): Promise<{
  members: StaffMember[];
  currentUserId: string;
}> {
  const session = await requireAdmin({ locale });
  const [profilesRes, studentsRes, emailMap] = await Promise.all([
    session.supabase
      .from("profiles")
      .select(
        "id, full_name, role, is_active, must_change_password, created_at, updated_at",
      )
      .order("is_active", { ascending: false })
      .order("full_name", { ascending: true }),
    session.supabase.from("students").select("assigned_to"),
    fetchAuthEmails(),
  ]);

  if (profilesRes.error) {
    throw new Error(`Failed loading staff: ${profilesRes.error.message}`);
  }

  const countMap = new Map<string, number>();
  for (const row of studentsRes.data ?? []) {
    countMap.set(row.assigned_to, (countMap.get(row.assigned_to) ?? 0) + 1);
  }

  const members: StaffMember[] = (profilesRes.data ?? []).map((p) => ({
    id: p.id,
    fullName: p.full_name,
    email: emailMap.get(p.id) ?? "",
    role: p.role,
    isActive: p.is_active,
    mustChangePassword: p.must_change_password,
    studentCount: countMap.get(p.id) ?? 0,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }));

  return { members, currentUserId: session.user.id };
}

async function fetchStaffDetailBundle(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  staffId: string,
) {
  const adminClient = createAdminClient();
  return Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, role, is_active, must_change_password, created_at, updated_at")
      .eq("id", staffId)
      .maybeSingle(),
    supabase
      .from("students")
      .select("id, first_name, last_name, status, registered_on, country_id, level_id")
      .eq("assigned_to", staffId)
      .order("registered_on", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("is_active", true)
      .neq("id", staffId)
      .order("full_name", { ascending: true }),
    supabase.from("countries").select("id, code, name_fr, name_en, name_ar"),
    supabase.from("levels").select("id, name_fr, name_en, name_ar"),
    adminClient.auth.admin.getUserById(staffId),
  ]);
}

function buildCountryMap(
  rows: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
  col: "name_fr" | "name_en" | "name_ar",
): Map<string, { code: string; name: string }> {
  return new Map(rows.map((r) => [r.id, { code: r.code, name: r[col] }]));
}

export async function getStaffDetail(
  locale: AppLocale,
  staffId: string,
): Promise<{ detail: StaffDetailData; currentUserId: string } | null> {
  const session = await requireAdmin({ locale });
  if (!uuidSchema.safeParse(staffId).success) return null;

  const [profileRes, studentsRes, candidatesRes, countriesRes, levelsRes, authRes] =
    await fetchStaffDetailBundle(session.supabase, staffId);

  if (profileRes.error || !profileRes.data) return null;

  const col = getLocaleNameColumn(locale);
  const assignedStudents = mapStudentSummaries(
    studentsRes.data ?? [],
    buildCountryMap(countriesRes.data ?? [], col),
    buildNameMap(levelsRes.data ?? [], col),
  );
  const activeCandidates = (candidatesRes.data ?? []).map((c) => ({
    id: c.id,
    fullName: c.full_name,
    role: c.role,
  }));
  const p = profileRes.data;

  return {
    detail: {
      member: {
        id: p.id,
        fullName: p.full_name,
        email: authRes.data?.user?.email ?? "",
        role: p.role,
        isActive: p.is_active,
        mustChangePassword: p.must_change_password,
        studentCount: assignedStudents.length,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      },
      assignedStudents,
      activeCandidates,
    },
    currentUserId: session.user.id,
  };
}
