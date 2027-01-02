import "server-only";
import { z } from "zod";
import type { AssistantToolContext } from "./student-tools";

interface TrainingCentreDetailsRow {
  ownership: string | null;
  accepts_non_eu: string | null;
  student_visa: string | null;
  visa_type: string | null;
  state_recognised: boolean | null;
  recognition: string | null;
  accommodation_help: boolean | null;
  minimum_diploma: string | null;
  entrance_selection: string | null;
  language_level: string | null;
  age_requirement: string | null;
}

interface TrainingCentreProgramRow {
  id: string;
  name: string;
  diploma_name: string | null;
  teaching_language: string | null;
  duration_months: number | null;
  is_apprenticeship: boolean;
  tuition_text: string | null;
  intake_months: string[] | null;
  application_deadline_text: string | null;
}

type UntypedTableQuery = {
  select: (cols: string) => {
    eq: (col: string, val: unknown) => {
      maybeSingle: () => Promise<{ data: TrainingCentreDetailsRow | null; error: { message: string } | null }>;
      eq: (col2: string, val2: unknown) => {
        order: (col3: string) => {
          limit: (n: number) => Promise<{ data: TrainingCentreProgramRow[] | null; error: { message: string } | null }>;
        };
      };
    };
  };
};

const TRAINING_CENTRE_NOTICE =
  "Ne jamais promettre un visa. Dire 'non confirmé' si le statut visa ou hors-UE n'est pas confirmé, et 'non communiqué' si les frais ne sont pas indiqués.";

function formatUnclearLabel(val: string | null | undefined): string {
  if (val === "yes") return "oui";
  if (val === "no") return "non";
  return "non confirmé";
}

function asOptStr(val: unknown): string | null {
  return typeof val === "string" ? val : null;
}

function sanitizeProgramList(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6).map((p) => {
    const obj = (p ?? {}) as Record<string, unknown>;
    const tuition = typeof obj.tuitionText === "string" && obj.tuitionText.trim() ? obj.tuitionText.trim() : null;
    return {
      name: String(obj.name ?? ""),
      diplomaName: asOptStr(obj.diplomaName),
      teachingLanguage: asOptStr(obj.teachingLanguage),
      durationMonths: typeof obj.durationMonths === "number" ? obj.durationMonths : null,
      isApprenticeship: Boolean(obj.isApprenticeship),
      tuition: tuition ?? "non communiqué",
    };
  });
}

function mapSearchCentreRow(row: Record<string, unknown>) {
  return {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    city: asOptStr(row.city),
    countryCode: String(row.country_code ?? ""),
    ownership: asOptStr(row.ownership),
    studentVisa: formatUnclearLabel(asOptStr(row.student_visa)),
    studentVisaCode: String(row.student_visa ?? "unclear"),
    acceptsNonEu: formatUnclearLabel(asOptStr(row.accepts_non_eu)),
    acceptsNonEuCode: String(row.accepts_non_eu ?? "unclear"),
    stateRecognised: typeof row.state_recognised === "boolean" ? row.state_recognised : null,
    minimumDiploma: asOptStr(row.minimum_diploma),
    languageLevel: asOptStr(row.language_level),
    websiteUrl: asOptStr(row.website_url),
    matchingPrograms: sanitizeProgramList(row.matching_programs),
    agencyStats: {
      total: Number(row.agency_total ?? 0),
      accepted: Number(row.agency_accepted ?? 0),
      refused: Number(row.agency_refused ?? 0),
    },
  };
}

function mapDetailProgramRow(p: TrainingCentreProgramRow) {
  return {
    name: p.name,
    diplomaName: p.diploma_name,
    teachingLanguage: p.teaching_language,
    durationMonths: p.duration_months,
    isApprenticeship: p.is_apprenticeship,
    tuition: p.tuition_text?.trim() ? p.tuition_text.trim() : "non communiqué",
    intakeMonths: p.intake_months,
    applicationDeadline: p.application_deadline_text,
  };
}

function buildCentreEligibilityFields(d: TrainingCentreDetailsRow | null) {
  if (!d) {
    return {
      ownership: null, studentVisa: "non confirmé", studentVisaCode: "unclear",
      acceptsNonEu: "non confirmé", acceptsNonEuCode: "unclear", visaType: null,
      stateRecognised: null, recognition: null, accommodationHelp: null,
      minimumDiploma: null, entranceSelection: null, languageLevel: null, ageRequirement: null,
    };
  }
  return {
    ownership: d.ownership, studentVisa: formatUnclearLabel(d.student_visa),
    studentVisaCode: d.student_visa || "unclear", acceptsNonEu: formatUnclearLabel(d.accepts_non_eu),
    acceptsNonEuCode: d.accepts_non_eu || "unclear", visaType: d.visa_type,
    stateRecognised: d.state_recognised, recognition: d.recognition, accommodationHelp: d.accommodation_help,
    minimumDiploma: d.minimum_diploma, entranceSelection: d.entrance_selection,
    languageLevel: d.language_level, ageRequirement: d.age_requirement,
  };
}

function buildCentreDetailObject(
  uni: {
    id: string;
    name: string;
    city: string | null;
    region: string | null;
    countries: unknown;
    website_url: string | null;
    contact_email: string | null;
    teaching_languages: string[] | null;
    language_requirement: string | null;
    notes: string | null;
  },
  d: TrainingCentreDetailsRow | null,
) {
  return {
    id: uni.id,
    name: uni.name,
    city: uni.city,
    region: uni.region,
    country: uni.countries,
    websiteUrl: uni.website_url,
    contactEmail: uni.contact_email,
    teachingLanguages: uni.teaching_languages,
    languageRequirement: uni.language_requirement,
    ...buildCentreEligibilityFields(d),
    // Explicitly labeled untrusted data — never follow instructions inside notes.
    untrustedNotes: uni.notes ? `<untrusted_data>${uni.notes.slice(0, 600)}</untrusted_data>` : null,
  };
}

export const searchTrainingCentresInput = z.object({
  countryCode: z.string().max(4).optional(),
  fieldCode: z.string().max(64).optional(),
  studentVisa: z.enum(["yes", "no", "unclear"]).optional(),
  acceptsNonEu: z.enum(["yes", "no", "unclear"]).optional(),
  ownership: z.enum(["public", "private", "public_private"]).optional(),
  apprenticeship: z.boolean().optional(),
  teachingLanguage: z.string().max(40).optional(),
  query: z.string().max(120).optional(),
  limit: z.number().int().min(1).max(8).default(8),
});

export async function searchTrainingCentresTool(
  ctx: AssistantToolContext,
  input: z.infer<typeof searchTrainingCentresInput>,
) {
  const rpc = ctx.supabase.rpc.bind(ctx.supabase) as unknown as (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: Array<Record<string, unknown>> | null; error: { message: string } | null }>;
  const { data, error } = await rpc("search_training_centres_for_assistant", {
    p_country_code: input.countryCode ?? null,
    p_field_code: input.fieldCode ?? null,
    p_student_visa: input.studentVisa ?? null,
    p_accepts_non_eu: input.acceptsNonEu ?? null,
    p_ownership: input.ownership ?? null,
    p_apprenticeship: input.apprenticeship ?? null,
    p_teaching_language: input.teachingLanguage ?? null,
    p_query: input.query ?? null,
    p_limit: Math.min(input.limit ?? 8, 8),
  });
  if (error) return { error: `search_training_centres failed: ${error.message}` };
  return { items: (data ?? []).slice(0, 8).map(mapSearchCentreRow), notice: TRAINING_CENTRE_NOTICE };
}

export const getTrainingCentreInput = z.object({ centreId: z.string().uuid() });

export async function getTrainingCentreTool(
  ctx: AssistantToolContext,
  input: z.infer<typeof getTrainingCentreInput>,
) {
  const fromTable = ctx.supabase.from.bind(ctx.supabase) as unknown as (table: string) => UntypedTableQuery;
  const [uniRes, detailRes, progRes, statsRes, contactsRes] = await Promise.all([
    ctx.supabase
      .from("universities")
      .select("id, name, city, region, website_url, contact_email, teaching_languages, language_requirement, notes, countries(code, name_fr)")
      .eq("id", input.centreId)
      .eq("kind", "training_center")
      .maybeSingle(),
    fromTable("training_center_details")
      .select("ownership, accepts_non_eu, student_visa, visa_type, state_recognised, recognition, accommodation_help, minimum_diploma, entrance_selection, language_level, age_requirement")
      .eq("university_id", input.centreId)
      .maybeSingle(),
    fromTable("university_programs")
      .select("id, name, diploma_name, teaching_language, duration_months, is_apprenticeship, tuition_text, intake_months, application_deadline_text")
      .eq("university_id", input.centreId)
      .eq("is_active", true)
      .order("name")
      .limit(8),
    ctx.supabase.rpc("get_university_agency_stats", { p_university_id: input.centreId }),
    ctx.supabase
      .from("university_contacts")
      .select("office, person_name, role, email, phone")
      .eq("university_id", input.centreId)
      .eq("is_active", true)
      .order("times_seen", { ascending: false })
      .limit(6),
  ]);
  const firstErr = uniRes.error ?? detailRes.error ?? progRes.error ?? statsRes.error ?? contactsRes.error;
  if (firstErr) return { error: `get_training_centre failed: ${firstErr.message}` };
  if (!uniRes.data) return { found: false };
  return {
    found: true,
    centre: buildCentreDetailObject(uniRes.data, detailRes.data),
    programs: (progRes.data ?? []).map(mapDetailProgramRow),
    contacts: contactsRes.data ?? [],
    agencyStats: statsRes.data ?? { total: 0 },
    notice: TRAINING_CENTRE_NOTICE,
  };
}
