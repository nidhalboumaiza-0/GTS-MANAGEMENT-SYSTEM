import type { PdfDateFormat, PdfFillContext, PdfFormFieldBox } from "./types";

export const FIXED_PDF_DATA_KEYS = [
  "student.first_name",
  "student.last_name",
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
  "application.university_name",
  "application.university_city",
  "application.university_country",
  "application.program_name",
  "application.applied_on",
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

const SIGNATURE_RE = /\b(signature|sign\b|signed|fait\s*a|date\s*(?:de\s*)?signature|signing\s*date|declaration|attest|je\s*soussigne|certifie|lu\s*et\s*approuve)\b/i;

export function isStudentToCompleteField(fieldName: string, label: string, dataKey: string | null): boolean {
  if (dataKey && STUDENT_ONLY_KEYS.has(dataKey)) return true;
  const hay = `${fieldName} ${label}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return SIGNATURE_RE.test(hay);
}

const DATE_KEYS = new Set<string>([
  "student.passport_expiry",
  "identity.birth_date",
  "identity.passport_issue_date",
  "application.applied_on",
]);

export function formatIsoDateForPdf(raw: string, fmt?: PdfDateFormat | null, splitPart?: PdfFormFieldBox["splitPart"]): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!m) return raw;
  const [, yyyy, mm, dd] = m;
  if (splitPart === "day" || fmt === "DD") return dd;
  if (splitPart === "month" || fmt === "MM") return mm;
  if (splitPart === "year" || fmt === "YYYY") return yyyy;
  if (fmt === "YYYY-MM-DD") return `${yyyy}-${mm}-${dd}`;
  if (fmt === "DDMMYYYY") return `${dd}${mm}${yyyy}`;
  return `${dd}/${mm}/${yyyy}`;
}

function buildStudentMap(ctx: PdfFillContext): Record<string, string | null | undefined> {
  const s = ctx.student;
  return {
    "student.first_name": s.firstName, "student.last_name": s.lastName,
    "student.full_name": `${s.lastName} ${s.firstName}`.trim(), "student.name_ar": s.nameAr,
    "student.email": s.email, "student.application_email": s.applicationEmail ?? s.email,
    "student.phone": s.phone, "student.address": s.address,
    "student.passport_number": s.passportNumber, "student.passport_expiry": s.passportExpiry,
    "student.country_name": s.countryNameFr, "student.level_name": s.levelNameFr, "student.desired_field": s.desiredFieldNameFr,
  };
}

function buildIdentityMap(ctx: PdfFillContext): Record<string, string | null | undefined> {
  const id = ctx.identity;
  if (!id) return {};
  return {
    "identity.birth_date": id.birthDate, "identity.birth_place": id.birthPlace,
    "identity.birth_country": id.birthCountry, "identity.nationality": id.nationality,
    "identity.sex": id.sex, "identity.marital_status": id.maritalStatus,
    "identity.father_name": id.fatherName, "identity.mother_name": id.motherName,
    "identity.national_id_number": id.nationalIdNumber,
    "identity.passport_issue_date": id.passportIssueDate, "identity.passport_issuing_authority": id.passportIssuingAuthority,
  };
}

function buildAppAgencyMap(ctx: PdfFillContext): Record<string, string | null | undefined> {
  const app = ctx.application;
  const ag = ctx.agency;
  return {
    "application.university_name": app?.universityName, "application.university_city": app?.universityCity,
    "application.university_country": app?.universityCountryFr, "application.program_name": app?.programName, "application.applied_on": app?.appliedOn,
    "agency.name": ag.name, "agency.email": ag.email, "agency.phone": ag.phone, "agency.address": ag.address, "agency.city": ag.city,
  };
}

export function resolvePdfDataValue(ctx: PdfFillContext, key: string): string | null {
  const override = ctx.overrides?.[key]?.trim();
  if (override) return override;
  const map = key.startsWith("student.") ? buildStudentMap(ctx) : key.startsWith("identity.") ? buildIdentityMap(ctx) : buildAppAgencyMap(ctx);
  const val = map[key]?.trim();
  return val && val.length > 0 ? val : null;
}

export function formatMappedPdfValue(raw: string, box: PdfFormFieldBox): string {
  let out = raw;
  if (box.dataKey && DATE_KEYS.has(box.dataKey)) {
    out = formatIsoDateForPdf(out, box.dateFormat, box.splitPart);
  }
  if (box.uppercase) out = out.toUpperCase();
  if (box.splitPart === "char" && typeof box.charIndex === "number" && box.charIndex >= 0) {
    return out.charAt(box.charIndex) || "";
  }
  return out;
}
