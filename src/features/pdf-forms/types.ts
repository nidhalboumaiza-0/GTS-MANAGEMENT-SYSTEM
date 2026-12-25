export type StudentSex = "M" | "F" | "X";
export type StudentMaritalStatus = "single" | "married" | "divorced" | "widowed" | "other";
export type MappingStatus = "pending" | "ready" | "failed" | "to_check";

export interface StudentIdentityRecord {
  studentId: string;
  birthDate: string | null;
  birthPlace: string | null;
  birthCountry: string | null;
  nationality: string | null;
  sex: StudentSex | null;
  maritalStatus: StudentMaritalStatus | null;
  fatherName: string | null;
  motherName: string | null;
  nationalIdNumber: string | null;
  passportIssueDate: string | null;
  passportIssuingAuthority: string | null;
  aiConsentOn: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
}

export interface MrzCheckResult {
  detected: boolean;
  valid: boolean;
  warnings: string[];
  fields: {
    documentNumber: string | null;
    nationality: string | null;
    surname: string | null;
    givenNames: string | null;
    birthDate: string | null;
    sex: StudentSex | null;
    expiryDate: string | null;
    personalNumber: string | null;
  };
}

export interface MrzFieldMismatch {
  field: string;
  aiValue: string | null;
  mrzValue: string | null;
}

export interface PassportExtractedFields {
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  birthCountry: string | null;
  nationality: string | null;
  sex: StudentSex | null;
  passportNumber: string | null;
  passportIssueDate: string | null;
  passportExpiryDate: string | null;
  passportIssuingAuthority: string | null;
  nationalIdNumber: string | null;
  fatherName: string | null;
  motherName: string | null;
  mrzLine1: string | null;
  mrzLine2: string | null;
}

export type PdfFieldInputType = "text" | "checkbox" | "radio" | "dropdown" | "option_list";
export type PdfDateFormat = "DD/MM/YYYY" | "YYYY-MM-DD" | "DDMMYYYY" | "DD" | "MM" | "YYYY";

export interface PdfCandidateZone {
  id: string;
  page: number;
  kind: "area" | "checkbox";
  x: number;
  y: number;
  width: number;
  height: number;
  nearbyLabel: string;
  reserved?: boolean;
}

export interface PdfFormFieldBox {
  id: string;
  /** AcroForm field name for fillable PDFs, or synthetic label for flat PDFs. */
  fieldName: string;
  label: string;
  fieldType: PdfFieldInputType;
  /** 0-based page index. */
  page: number;
  /** Normalized coordinates (0..1 from top-left of page) for overlay editor & flat drawing. */
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize?: number;
  align?: "start" | "center" | "end";
  /** Fixed allow-list key (null = leave unmapped). */
  dataKey: string | null;
  dateFormat?: PdfDateFormat | null;
  splitPart?: "full" | "day" | "month" | "year" | "char" | null;
  charIndex?: number | null;
  uppercase?: boolean;
  multiline?: boolean;
  maxLength?: number | null;
  /** When set on a checkbox/flat box, tick/draw X only when the student value matches this value. */
  matchValue?: string | null;
  options?: string[];
  optionMap?: Record<string, string>;
  /** Reference to the detected candidate zone in flat PDFs (prevents AI from inventing coords). */
  candidateId?: string | null;
  /** True when the position came from a scanned/textless page and must be checked by staff. */
  needsCheck?: boolean;
  /** True when the field is a signature, signing date, or student declaration. */
  studentToComplete?: boolean;
  /** Optional question number extracted from label (e.g. "Q12"). */
  questionNumber?: string | null;
  /** Optional full printed question title for checkbox/radio groups (never an option text). */
  questionLabel?: string | null;
  /** B6: When true (e.g. French visa form), refuse Arabic text and ask staff to write in Latin letters. */
  latinOnly?: boolean;
}

export interface PdfFormTemplateSummary {
  id: string;
  name: string;
  countryId: string | null;
  countryCode: string | null;
  storagePath: string;
  fileHash: string;
  formType: "fillable" | "flat";
  pageCount: number;
  fileSize: number;
  mapping: PdfFormFieldBox[];
  mappingStatus: MappingStatus;
  mappingError: string | null;
  mappingEditedByHuman: boolean;
  aiMappedAt: string | null;
  isActive: boolean;
  createdAt: string;
  canReplacePreset?: boolean;
  presetAvailable?: boolean;
}

export interface PdfFillContext {
  student: {
    id: string;
    firstName: string;
    lastName: string;
    nameAr: string | null;
    email: string | null;
    applicationEmail: string | null;
    phone: string | null;
    address: string | null;
    passportNumber: string | null;
    passportExpiry: string | null;
    countryCode: string | null;
    countryNameFr: string | null;
    levelNameFr: string | null;
    desiredFieldNameFr: string | null;
  };
  identity: StudentIdentityRecord | null;
  application: {
    id: string;
    universityName: string | null;
    universityCity: string | null;
    universityCountryFr: string | null;
    universityAddress?: string | null;
    universityEmail?: string | null;
    universityPhone?: string | null;
    programName: string | null;
    appliedOn: string | null;
  } | null;
  agency: {
    name: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
  };
  overrides?: Record<string, string>;
}

export type PdfFillWarningReason =
  | "does_not_fit"
  | "exceeds_max_length"
  | "option_unmatched"
  | "field_missing"
  | "read_only"
  | "unknown_value";

export interface PdfFillWarning {
  fieldName: string;
  boxId?: string;
  label?: string;
  reason: PdfFillWarningReason;
  attemptedValue?: string;
}

export interface PdfFillMissingItem {
  dataKey: string;
  label: string;
  fieldName: string;
  boxId: string;
  page: number;
  hasDbField: boolean;
  saveableKey: string | null;
  inputType: "text" | "date" | "choice";
  questionNumber: string | null;
  options?: string[];
  reason?: "missing" | "arabic_latin_required" | "ambiguous_choice";
}

export interface PdfFillOutcome {
  pdfBytes: Uint8Array;
  missingFields: PdfFillMissingItem[];
  studentToComplete: string[];
  warnings: PdfFillWarning[];
  filledCount: number;
  totalQuestions: number;
  answeredCount: number;
}
