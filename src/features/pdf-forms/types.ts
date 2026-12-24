export type StudentSex = "M" | "F" | "X";
export type StudentMaritalStatus = "single" | "married" | "divorced" | "widowed" | "other";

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
  maxLength?: number | null;
  options?: string[];
  optionMap?: Record<string, string>;
  /** True when the field is a signature, signing date, or student declaration. */
  studentToComplete?: boolean;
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
  aiMappedAt: string | null;
  isActive: boolean;
  createdAt: string;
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

export interface PdfFillWarning {
  fieldName: string;
  reason: "overflow" | "option_unmatched" | "field_missing" | "read_only";
}

export interface PdfFillMissingItem {
  dataKey: string;
  label: string;
  fieldName: string;
}

export interface PdfFillOutcome {
  pdfBytes: Uint8Array;
  missingFields: PdfFillMissingItem[];
  studentToComplete: string[];
  warnings: PdfFillWarning[];
  filledCount: number;
}
