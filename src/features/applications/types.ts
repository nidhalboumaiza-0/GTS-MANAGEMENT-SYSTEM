export type ApplicationStatus =
  | "preparing"
  | "submitted"
  | "accepted"
  | "refused"
  | "withdrawn";

export type ApplicationTargetKind = "university" | "training_center";

export type SupportedCurrency = "EUR" | "TND" | "CHF" | "RON";

export interface ApplicationFeeItem {
  id: string;
  applicationId: string;
  studentId: string;
  amount: number;
  currency: string;
  paidOn: string;
  paidById: string | null;
  paidByName: string;
  receiptPath: string | null;
  recordedByName: string;
  createdAt: string;
}

export interface ApplicationDocumentItem {
  documentTypeId: string;
  documentCode: string;
  documentName: string;
  sentOn: string;
}

export interface ApplicationRequiredDocItem {
  documentTypeId: string;
  documentCode: string;
  documentName: string;
  origin: "base" | "country_level" | "university";
  status: "missing" | "received" | "to_translate" | "translated" | "validated" | "rejected";
  studentDocumentId: string | null;
  needsTranslation: boolean;
  sentOn: string | null;
  note: string | null;
}

export interface ApplicationListItem {
  id: string;
  studentId: string;
  universityId: string;
  universityKind?: "university" | "school" | "platform" | "training_center";
  universityName: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  websiteUrl: string | null;
  applicationUrl: string | null;
  programId: string | null;
  programName: string | null;
  platformId: string | null;
  platformName: string | null;
  appliedOn: string;
  isFree: boolean;
  expectedFeeAmount: number | null;
  expectedFeeCurrency: string | null;
  status: ApplicationStatus;
  statusSetByAi?: boolean;
  statusConfirmedAt?: string | null;
  note: string | null;
  documents: ApplicationDocumentItem[];
  requiredDocs?: ApplicationRequiredDocItem[];
  fees: ApplicationFeeItem[];
}

export interface StudentPaymentItem {
  id: string;
  studentId: string;
  amount: number;
  currency: string;
  receivedOn: string;
  note: string | null;
  recordedByName: string;
  createdAt: string;
}

export interface CurrencyBalanceSummary {
  currency: string;
  totalPaid: number;
  totalReceived: number;
  balanceOwed: number;
}

export interface CascadeProgramOption {
  id: string;
  universityId: string;
  name: string;
  levelId: string | null;
  levelName: string | null;
  studyFieldId: string | null;
  studyFieldName: string | null;
  teachingLanguage: string | null;
  diplomaName?: string | null;
  durationMonths?: number | null;
  intakeMonths?: number[] | null;
  tuitionText?: string | null;
  isApprenticeship?: boolean | null;
  isFree: boolean;
  feeAmount: number | null;
  feeCurrency: string | null;
}

export interface CascadeUniversityOption {
  id: string;
  kind: "university" | "school" | "platform" | "training_center";
  name: string;
  countryId: string;
  city: string | null;
  websiteUrl: string | null;
  applicationUrl: string | null;
  offersDoctorate: boolean;
  howToApply: string | null;
  languageRequirement: string | null;
  doctorateHowToApply: string | null;
  doctorateLanguageRequirement: string | null;
  requiredDocuments: {
    licence: string[];
    master: string[];
    doctorate: string[];
  };
  studentVisa?: "yes" | "no" | "unclear";
  acceptsNonEu?: "yes" | "no" | "unclear";
  visaNotes?: string | null;
  isFree: boolean;
  defaultFeeAmount: number | null;
  feeCurrency: string | null;
  levelIds: string[];
  studyFieldIds: string[];
  programs: CascadeProgramOption[];
}

export interface CatalogPlatformOption {
  id: string;
  sourceKey: string | null;
  name: string;
  countryId: string;
  countryCode: string;
  websiteUrl: string | null;
  applicationUrl: string | null;
}

export interface SuggestedUniversityItem {
  id: string;
  kind?: ApplicationTargetKind;
  name: string;
  city: string | null;
  countryCode: string;
  countryName: string;
  teachingLanguages: string[];
  agencyApplicationCount: number;
  alreadyApplied: boolean;
  studentVisa?: "yes" | "no" | "unclear";
}

export interface StudentApplicationDocOption {
  documentTypeId: string;
  code: string;
  name: string;
  alreadyHasStudentDoc: boolean;
}

export interface StudentApplicationsBundle {
  applicationFileId?: string | null;
  applications: ApplicationListItem[];
  payments: StudentPaymentItem[];
  financeByCurrency: CurrencyBalanceSummary[];
  suggestedUniversities: SuggestedUniversityItem[];
  suggestedTrainingCentres?: SuggestedUniversityItem[];
  formationProLevelId?: string;
  countries: Array<{ id: string; code: string; name: string }>;
  levels: Array<{ id: string; code: string; name: string }>;
  studyFields: Array<{ id: string; code: string; name: string }>;
  platforms: CatalogPlatformOption[];
  initialUniversities: CascadeUniversityOption[];
  initialTrainingCentres?: CascadeUniversityOption[];
  documentOptions: StudentApplicationDocOption[];
  todayTunis: string;
}

export interface UniversityAgencyHistoryEntry {
  applicationId: string;
  studentId: string;
  studentName: string;
  photoUrl?: string | null;
  levelName: string;
  programName: string | null;
  appliedOn: string;
  status: ApplicationStatus;
}

export interface UniversityAgencyHistory {
  totalCount: number;
  preparingCount: number;
  submittedCount: number;
  acceptedCount: number;
  refusedCount: number;
  withdrawnCount: number;
  entries: UniversityAgencyHistoryEntry[];
}

export interface StartApplicationStudentOption {
  id: string;
  fullName: string;
  photoUrl?: string | null;
  countryCode: string;
  countryName: string;
  levelName: string;
}
