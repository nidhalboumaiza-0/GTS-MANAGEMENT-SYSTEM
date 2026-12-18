import type { StudentFileKind, StudentFileStatus } from "@/features/documents";

export interface RawDocumentSpec {
  name: string;
  appliesTo: string | null;
  details: string | null;
  legalisationOrApostille: boolean | null;
  translationRequired: boolean | null;
}

export interface RequirementDocSummary {
  id: string;
  documentTypeId: string;
  documentCode: string;
  documentName: string;
  needsTranslation: boolean;
  legalisationOrApostille: boolean | null;
  appliesTo: string | null;
  sourceLabel: string | null;
  notes: string | null;
}

export interface VisaTypeOption {
  id: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  visaType: string;
  visaName: string | null;
  docsSourceVisaTypeId: string | null;
}

export interface VisaGuideItem {
  id: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  visaType: string;
  visaName: string | null;
  docsSourceVisaTypeId: string | null;
  docsSourceVisaTypeName: string | null;
  visaFee: string | null;
  otherFees: string | null;
  processingTime: string | null;
  financialRequirement: string | null;
  whereToApply: string | null;
  howToApply: string | null;
  afterArrival: string | null;
  notes: string | null;
  source: string | null;
  sourceUrls: string[];
  lastCheckedAt: string | null;
  requirements: RequirementDocSummary[];
  rawRequiredDocuments: RawDocumentSpec[];
}

export interface ScholarshipCatalogItem {
  id: string;
  name: string;
  provider: string | null;
  countryId: string | null;
  countryCode: string | null;
  countryName: string | null;
  countryLabel: string | null;
  universityId: string | null;
  universityName: string | null;
  levels: string[];
  fields: string | null;
  studyFieldIds: string[];
  isAllFields: boolean;
  isMesrs: boolean;
  amountText: string | null;
  durationText: string | null;
  deadlineText: string | null;
  url: string | null;
  eligibilityForTunisians: string | null;
  howToApply: string | null;
  notes: string | null;
  source: string | null;
  sourceUrls: string[];
  lastCheckedAt: string | null;
  isActive: boolean;
  requirements: RequirementDocSummary[];
  rawRequiredDocuments: RawDocumentSpec[];
}

export interface StudentFileRecord {
  id: string;
  studentId: string;
  kind: StudentFileKind;
  countryId: string | null;
  countryCode: string | null;
  countryName: string | null;
  visaTypeId: string | null;
  visaType: string | null;
  visaName: string | null;
  scholarshipId: string | null;
  scholarshipName: string | null;
  scholarshipProvider: string | null;
  amountText: string | null;
  deadlineText: string | null;
  url: string | null;
  status: StudentFileStatus;
  createdAt: string;
}

export interface StudentFilesBundle {
  visaFiles: StudentFileRecord[];
  scholarshipFiles: StudentFileRecord[];
  availableVisaTypes: VisaTypeOption[];
  availableScholarships: ScholarshipCatalogItem[];
}

export type VisaScholarshipErrorKey =
  | "invalidInput"
  | "forbiddenEdit"
  | "notFound"
  | "alreadyExists"
  | "actionFailed";

export interface VisaScholarshipActionResult {
  ok?: boolean;
  fileId?: string;
  errorKey?: VisaScholarshipErrorKey;
}
