export const ALLOWED_DEV_PROJECT_REF = "qefnicuuhtnakbuiujuq";

/**
 * Strict test leftover patterns: ONLY an exact known test prefix followed by a 13-digit run ID.
 * Never matches substring patterns (e.g. "Karlsruhe" containing "rls").
 */
const STRICT_DOC_TYPE_CODE_RE =
  /^(?:cv|mod6_temp|zz_test_[a-z0-9_]+)_\d{13}$/;

const STRICT_UNIVERSITY_NAME_RE =
  /^(?:ETH Mod9|ETH Mod10|Univ Mod15B|Mod15 Univ|Mod15 E2E Univ|Inline E2E Univ|Inline Univ|Institut Test|Temp Source|Temp Target|Fix16b Uni|Stat16b Main Uni|Stat16b Second Uni|E2E Draft Uni) \d{13}$|^zz_test_[A-Za-z0-9_ -]+[ _]\d{13}$/;

const STRICT_PDF_TEMPLATE_NAME_RE =
  /^(?:E2E Form|Test Form|Dup|Fix16c Tpl) \d{13}$|^zz_test_[A-Za-z0-9_ -]+[ _]\d{13}$/;

const STRICT_ZZ_TEST_CODE_RE = /^zz_test_[a-z0-9_]+_\d{13}$/;

export function assertDevProjectUrl(supabaseUrl: string | undefined): void {
  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
  }
  let host = "";
  try {
    host = new URL(supabaseUrl).hostname.toLowerCase();
  } catch {
    throw new Error(`Invalid NEXT_PUBLIC_SUPABASE_URL: ${supabaseUrl}`);
  }
  if (host !== `${ALLOWED_DEV_PROJECT_REF}.supabase.co`) {
    throw new Error(
      `Refusing to run cleanup on non-dev project host "${host}". Expected "${ALLOWED_DEV_PROJECT_REF}.supabase.co".`,
    );
  }
}

export function matchesStrictTestDocTypeCode(code: string): boolean {
  return STRICT_DOC_TYPE_CODE_RE.test(code);
}

export function matchesStrictTestUniversityName(name: string): boolean {
  return STRICT_UNIVERSITY_NAME_RE.test(name);
}

export function matchesStrictTestPdfTemplateName(name: string): boolean {
  return STRICT_PDF_TEMPLATE_NAME_RE.test(name);
}

export function matchesStrictZzTestCode(code: string): boolean {
  return STRICT_ZZ_TEST_CODE_RE.test(code);
}

export function evaluateDocTypeDeletionSafety(input: {
  inRequirementsCount: number;
  inVisaRequirementsCount: number;
  inScholarshipRequirementsCount: number;
  inUniversityDocTypesCount: number;
  filesCount: number;
  nonMissingStatuses: string[];
}): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (input.inRequirementsCount > 0) {
    reasons.push(`in requirements (${input.inRequirementsCount})`);
  }
  if (input.inVisaRequirementsCount > 0) {
    reasons.push(`in visa_requirements (${input.inVisaRequirementsCount})`);
  }
  if (input.inScholarshipRequirementsCount > 0) {
    reasons.push(`in scholarship_requirements (${input.inScholarshipRequirementsCount})`);
  }
  if (input.inUniversityDocTypesCount > 0) {
    reasons.push(`in university_document_types (${input.inUniversityDocTypesCount})`);
  }
  if (input.filesCount > 0) {
    reasons.push(`has document_files (${input.filesCount})`);
  }
  if (input.nonMissingStatuses.length > 0) {
    reasons.push(`has student_documents with status [${input.nonMissingStatuses.join(", ")}]`);
  }
  return { allowed: reasons.length === 0, reasons };
}

export function evaluateUniversityDeletionSafety(input: {
  applicationsCount: number;
  feesCount: number;
  contactsCount: number;
  reportsCount: number;
  realFavouritesCount: number;
  scholarshipsCount: number;
}): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (input.applicationsCount > 0) reasons.push(`has applications (${input.applicationsCount})`);
  if (input.feesCount > 0) reasons.push(`has application_fees (${input.feesCount})`);
  if (input.contactsCount > 0) reasons.push(`has university_contacts (${input.contactsCount})`);
  if (input.reportsCount > 0) reasons.push(`has university_reports (${input.reportsCount})`);
  if (input.realFavouritesCount > 0) {
    reasons.push(`has real-user favourites (${input.realFavouritesCount})`);
  }
  if (input.scholarshipsCount > 0) reasons.push(`has scholarships (${input.scholarshipsCount})`);
  return { allowed: reasons.length === 0, reasons };
}
