import type { TeachingLanguage } from "./importer";

export type UniversityKind = "university" | "school" | "platform";
export type UniversityReportStatus = "open" | "fixed" | "dismissed";
export type UniversitySortKey = "name_asc" | "name_desc" | "city_asc";
export type UniversityViewMode = "cards" | "table";
export type DoctorateFilter = "all" | "yes" | "no";

export interface UniversityLevelOption {
  id: string;
  code: string;
  name: string;
}

export interface UniversityFieldOption {
  id: string;
  code: string;
  name: string;
  sourceLabel?: string | null;
}

export interface UniversityCountryOption {
  id: string;
  code: string;
  name: string;
}

export interface UniversityCountrySummary {
  id: string;
  code: string;
  name: string;
  universityCount: number;
  doctorateCount: number;
  topFields: Array<{ id: string; code: string; name: string; count: number }>;
}

export interface UniversityListFilters {
  countryCode: string;
  levelCode?: string;
  fieldCode?: string;
  cityOrRegion?: string;
  doctorate?: DoctorateFilter;
  teachingLang?: string;
  usedOnly?: boolean;
  q?: string;
  sort?: UniversitySortKey;
  view?: UniversityViewMode;
  showInactive?: boolean;
  page?: number;
}

export interface UniversityListItem {
  id: string;
  kind: UniversityKind;
  name: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  city: string | null;
  region: string | null;
  websiteUrl: string | null;
  applicationUrl: string | null;
  acceptsTunisian: boolean;
  offersDoctorate: boolean;
  teachingLanguages: TeachingLanguage[];
  isActive: boolean;
  isFavourite: boolean;
  levels: UniversityLevelOption[];
  fields: UniversityFieldOption[];
}

export interface CountryExplorerResult {
  country: UniversityCountryOption;
  items: UniversityListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  levels: UniversityLevelOption[];
  fields: UniversityFieldOption[];
  cityRegionOptions: string[];
  isAdmin: boolean;
}

export interface UniversityProgramItem {
  id: string;
  universityId: string;
  name: string;
  studyFieldId: string | null;
  studyFieldName: string | null;
  levelId: string | null;
  levelName: string | null;
  teachingLanguage: string | null;
  isFree: boolean;
  feeAmount: number | null;
  feeCurrency: string | null;
  url: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface UniversityDetail {
  id: string;
  kind: UniversityKind;
  sourceKey: string | null;
  name: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  city: string | null;
  region: string | null;
  websiteUrl: string | null;
  applicationUrl: string | null;
  contactEmail: string | null;
  phone: string | null;
  acceptsTunisian: boolean;
  howToApply: string | null;
  languageRequirement: string | null;
  teachingLanguages: TeachingLanguage[];
  offersDoctorate: boolean;
  doctorateHowToApply: string | null;
  doctorateLanguageRequirement: string | null;
  requiredDocuments: {
    licence: string[];
    master: string[];
    doctorate: string[];
  };
  source: string | null;
  lastCheckedAt: string | null;
  isFree: boolean;
  defaultFeeAmount: number | null;
  feeCurrency: string | null;
  emailDomains: string[];
  notes: string | null;
  isActive: boolean;
  isFavourite: boolean;
  levels: UniversityLevelOption[];
  fields: UniversityFieldOption[];
  programs: UniversityProgramItem[];
  openReportCount: number;
  isAdmin: boolean;
}

export interface SpecialtySummaryItem {
  id: string;
  code: string;
  name: string;
  universityCount: number;
}

export interface SpecialtyCountryGroup {
  countryId: string;
  countryCode: string;
  countryName: string;
  universities: UniversityListItem[];
}

export interface UniversityPickerOption {
  id: string;
  name: string;
  countryCode: string;
  countryName: string;
  city: string | null;
}

export interface UniversityReportItem {
  id: string;
  universityId: string;
  universityName: string;
  countryCode: string;
  countryName: string;
  reportedByName: string;
  message: string;
  status: UniversityReportStatus;
  handledByName: string | null;
  handledAt: string | null;
  createdAt: string;
}

export interface StudyFieldAdminItem {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  sortOrder: number;
  isActive: boolean;
  aliasCount: number;
}

export type {
  CatalogSuggestionEntityType,
  CatalogSuggestionItem,
  CatalogSuggestionSourceEmail,
  CatalogSuggestionStatus,
  UniversityContactItem,
} from "./catalog-types";
