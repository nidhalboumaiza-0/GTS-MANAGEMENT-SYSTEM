import type { ConfigCountry, ConfigDocumentType, ConfigLevel, ConfigRequirement } from "./types";

export interface ListVerificationMeta {
  listKind: "base" | "country_level" | "visa" | "scholarship";
  countryId: string | null;
  levelId: string | null;
  visaTypeId: string | null;
  scholarshipId: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  editedByHuman: boolean;
}

export interface BaseRequirementItem {
  id: string;
  documentTypeId: string;
  levelId: string | null;
  needsTranslation: boolean;
  note: string | null;
  sortOrder: number;
}

export interface HubDocTypeItem extends ConfigDocumentType {
  onePerYear: boolean;
  isSensitive: boolean;
  listUsageCount: number;
  studentUsageCount: number;
}

export interface HubRequirementItem extends ConfigRequirement {
  note: string | null;
  sortOrder: number;
}

export interface RawSourceDocLine {
  name: string;
  details: string | null;
  appliesTo: string | null;
  translationRequired: boolean;
}

export interface HubVisaReqItem {
  id: string;
  visaTypeId: string;
  documentTypeId: string;
  needsTranslation: boolean;
  legalisationOrApostille: boolean | null;
  appliesTo: string;
  appliesToLevels: string[] | null;
  sourceLabel: string | null;
  notes: string | null;
  sortOrder: number;
}

export interface HubVisaTypeItem {
  id: string;
  countryId: string;
  visaType: string;
  visaName: string | null;
  docsSourceVisaTypeId: string | null;
  dependentVisaNames: string[];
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
  rawRequiredDocuments: RawSourceDocLine[];
  openFilesCount: number;
  verification: ListVerificationMeta | null;
  requirements: HubVisaReqItem[];
}

export interface HubScholarshipReqItem {
  id: string;
  scholarshipId: string;
  documentTypeId: string;
  needsTranslation: boolean;
  legalisationOrApostille: boolean | null;
  notes: string | null;
  sortOrder: number;
}

export interface HubScholarshipItem {
  id: string;
  name: string;
  countryId: string | null;
  countryLabel: string | null;
  isActive: boolean;
  rawRequiredDocuments: RawSourceDocLine[];
  openFilesCount: number;
  verification: ListVerificationMeta | null;
  requirements: HubScholarshipReqItem[];
}

export interface OpenFilesImpactSummary {
  affectedOpenFiles: number;
  added: number;
  removed: number;
  keptOptional: number;
}

export interface RequirementsHubData {
  countries: ConfigCountry[];
  levels: ConfigLevel[];
  documentTypes: HubDocTypeItem[];
  baseRequirements: BaseRequirementItem[];
  baseVerification: ListVerificationMeta | null;
  requirements: HubRequirementItem[];
  cellVerifications: Record<string, ListVerificationMeta>;
  openCountsByPair: Record<string, number>;
  visaTypes: HubVisaTypeItem[];
  scholarships: HubScholarshipItem[];
}
