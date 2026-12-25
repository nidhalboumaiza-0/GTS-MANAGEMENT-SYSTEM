import type { PdfDateFormat, PdfFillContext, PdfFormFieldBox } from "./types";

export const FIXED_PDF_DATA_KEYS = [
  "student.first_name",
  "student.last_name",
  "student.previous_last_names",
  "student.full_name",
  "student.name_ar",
  "student.email",
  "student.application_email",
  "student.phone",
  "student.address",
  "student.passport_number",
  "student.passport_expiry",
  "student.country_name",
  "student.level_name",
  "student.desired_field",
  "student.occupation",
  "student.current_school",
  "identity.travel_document_type",
  "identity.birth_date",
  "identity.birth_place",
  "identity.birth_country",
  "identity.nationality",
  "identity.birth_nationality",
  "identity.sex",
  "identity.marital_status",
  "identity.father_name",
  "identity.mother_name",
  "identity.national_id_number",
  "identity.passport_issue_date",
  "identity.passport_issuing_authority",
  "identity.lives_abroad",
  "identity.residence_permit",
  "identity.residence_permit_issue_date",
  "identity.residence_permit_expiry",
  "application.university_name",
  "application.university_city",
  "application.university_country",
  "application.host_school_name",
  "application.host_school_address",
  "application.host_school_email",
  "application.host_school_phone",
  "application.program_name",
  "application.applied_on",
  "stay.host_address",
  "stay.arrival_date",
  "stay.length_of_stay",
  "stay.purpose",
  "stay.means_of_support",
  "stay.scholarship_flag",
  "stay.scholarship_details",
  "stay.financial_sponsor",
  "stay.sponsor_details",
  "stay.family_in_host_country",
  "stay.family_details",
  "stay.previous_long_stays",
  "stay.previous_stay_details",
  "stay.previous_stay_addresses",
  "stay.minor_guardian",
  "agency.name",
  "agency.email",
  "agency.phone",
  "agency.address",
  "agency.city",
  "manual.student_signature",
  "manual.signing_date",
  "manual.student_declaration",
] as const;

export type PdfDataKey = (typeof FIXED_PDF_DATA_KEYS)[number];

export const STUDENT_ONLY_KEYS = new Set<string>([
  "manual.student_signature",
  "manual.signing_date",
  "manual.student_declaration",
]);

export const IDENTITY_SAVEABLE_KEYS = new Set<string>([
  "identity.birth_date",
  "identity.birth_place",
  "identity.birth_country",
  "identity.nationality",
  "identity.sex",
  "identity.marital_status",
  "identity.father_name",
  "identity.mother_name",
  "identity.national_id_number",
  "identity.passport_issue_date",
  "identity.passport_issuing_authority",
]);

export const PDF_DATE_KEYS = new Set<string>([
  "student.passport_expiry",
  "identity.birth_date",
  "identity.passport_issue_date",
  "identity.residence_permit_issue_date",
  "identity.residence_permit_expiry",
  "application.applied_on",
  "stay.arrival_date",
]);

const SIGNATURE_RE = /\b(signature|sign\b|signed|fait\s*a|date\s*(?:de\s*)?signature|signing\s*date|declaration|attest|je\s*soussigne|certifie|lu\s*et\s*approuve)\b/i;

export function isStudentToCompleteField(fieldName: string, label: string, dataKey: string | null): boolean {
  if (dataKey && STUDENT_ONLY_KEYS.has(dataKey)) return true;
  const hay = `${fieldName} ${label}`.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return SIGNATURE_RE.test(hay);
}

/** Normalizes DD/MM/YYYY or YYYY-MM-DD input into ISO YYYY-MM-DD. Returns null if invalid. */
export function normalizePdfDateInput(raw: string): string | null {
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) {
    const [, y, m, d] = iso;
    return Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? `${y}-${m}-${d}` : null;
  }
  const fr = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (fr) {
    const dd = fr[1].padStart(2, "0");
    const mm = fr[2].padStart(2, "0");
    return Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31 ? `${fr[3]}-${mm}-${dd}` : null;
  }
  return null;
}

export function formatIsoDateForPdf(raw: string, fmt?: PdfDateFormat | null, splitPart?: PdfFormFieldBox["splitPart"]): string {
  const iso = normalizePdfDateInput(raw) ?? raw.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return raw;
  const [, yyyy, mm, dd] = m;
  if (splitPart === "day" || fmt === "DD") return dd;
  if (splitPart === "month" || fmt === "MM") return mm;
  if (splitPart === "year" || fmt === "YYYY") return yyyy;
  if (fmt === "YYYY-MM-DD") return `${yyyy}-${mm}-${dd}`;
  if (fmt === "DDMMYYYY") return `${dd}${mm}${yyyy}`;
  return `${dd}/${mm}/${yyyy}`;
}

export function getPdfDataKeyLabelKey(key: string): string {
  return key.replace(/\./g, "_");
}

function buildStudentMap(ctx: PdfFillContext): Record<string, string | null | undefined> {
  const s = ctx.student;
  return {
    "student.first_name": s.firstName,
    "student.last_name": s.lastName,
    "student.full_name": `${s.lastName} ${s.firstName}`.trim(),
    "student.name_ar": s.nameAr,
    "student.email": s.email,
    "student.application_email": s.applicationEmail ?? s.email,
    "student.phone": s.phone,
    "student.address": s.address,
    "student.passport_number": s.passportNumber,
    "student.passport_expiry": s.passportExpiry,
    "student.country_name": s.countryNameFr,
    "student.level_name": s.levelNameFr,
    "student.desired_field": s.desiredFieldNameFr,
    "student.occupation": s.levelNameFr ? "Étudiant" : null,
  };
}

function buildIdentityMap(ctx: PdfFillContext): Record<string, string | null | undefined> {
  const id = ctx.identity;
  const base: Record<string, string | null | undefined> = { "identity.travel_document_type": ctx.student.passportNumber ? "Passeport ordinaire" : null };
  if (!id) return base;
  return {
    ...base,
    "identity.birth_date": id.birthDate, "identity.birth_place": id.birthPlace,
    "identity.birth_country": id.birthCountry, "identity.nationality": id.nationality,
    "identity.sex": id.sex, "identity.marital_status": id.maritalStatus,
    "identity.father_name": id.fatherName, "identity.mother_name": id.motherName,
    "identity.national_id_number": id.nationalIdNumber,
    "identity.passport_issue_date": id.passportIssueDate,
    "identity.passport_issuing_authority": id.passportIssuingAuthority,
  };
}

function buildAppAgencyMap(ctx: PdfFillContext): Record<string, string | null | undefined> {
  const app = ctx.application;
  const ag = ctx.agency;
  const appFields: Record<string, string | null | undefined> = app ? {
    "application.university_name": app.universityName,
    "application.university_city": app.universityCity,
    "application.university_country": app.universityCountryFr,
    "application.host_school_name": app.universityName,
    "application.host_school_address": app.universityAddress ?? app.universityCity,
    "application.host_school_email": app.universityEmail,
    "application.host_school_phone": app.universityPhone,
    "application.program_name": app.programName,
    "application.applied_on": app.appliedOn,
  } : {};
  return {
    ...appFields,
    "stay.purpose": ctx.student.levelNameFr ? "Études supérieures" : null,
    "agency.name": ag.name, "agency.email": ag.email, "agency.phone": ag.phone,
    "agency.address": ag.address, "agency.city": ag.city,
  };
}

export function resolvePdfDataValue(ctx: PdfFillContext, key: string): string | null {
  const override = ctx.overrides?.[key]?.trim();
  if (override) return PDF_DATE_KEYS.has(key) ? (normalizePdfDateInput(override) ?? override) : override;
  const map = key.startsWith("student.") ? buildStudentMap(ctx) : key.startsWith("identity.") ? buildIdentityMap(ctx) : buildAppAgencyMap(ctx);
  const val = map[key]?.trim();
  return val && val.length > 0 ? val : null;
}

export function formatMappedPdfValue(raw: string, box: PdfFormFieldBox): string {
  let out = raw;
  if (box.dataKey && PDF_DATE_KEYS.has(box.dataKey)) {
    out = formatIsoDateForPdf(out, box.dateFormat, box.splitPart);
  }
  if (box.uppercase) out = out.toUpperCase();
  if (box.splitPart === "char" && typeof box.charIndex === "number" && box.charIndex >= 0) {
    return out.charAt(box.charIndex) || "";
  }
  return out;
}

export const SAMPLE_PDF_PREVIEW_VALUES: Partial<Record<PdfDataKey, string>> = {
  "student.first_name": "Amine",
  "student.last_name": "TRABELSI",
  "student.full_name": "TRABELSI Amine",
  "student.name_ar": "أمين الطرابلسي",
  "student.email": "amine@example.tn",
  "student.phone": "+216 20 123 456",
  "student.address": "12 Rue de Tunis",
  "student.passport_number": "X1234567",
  "student.passport_expiry": "01/06/2033",
  "identity.birth_date": "12/04/2003",
  "identity.birth_place": "Tunis",
  "identity.birth_country": "Tunisie",
  "identity.nationality": "Tunisienne",
  "identity.sex": "M",
  "identity.marital_status": "single",
  "identity.passport_issue_date": "01/06/2023",
  "identity.passport_issuing_authority": "Ministère de l'Intérieur",
  "identity.travel_document_type": "Passeport ordinaire",
  "student.occupation": "Étudiant",
  "application.host_school_name": "Université de Bordeaux",
  "stay.arrival_date": "01/09/2027",
  "stay.length_of_stay": "12 mois",
  "stay.purpose": "Études supérieures",
};
