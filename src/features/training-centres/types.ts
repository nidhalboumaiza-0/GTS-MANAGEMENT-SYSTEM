export type TriState = "yes" | "no" | "unclear";
export type TrainingOwnership = "public" | "private" | "public_private";

export interface TrainingRefOption {
  id: string;
  code: string;
  name: string;
}

export interface TrainingCountrySummary {
  countryId: string;
  code: string;
  name: string;
  centreCount: number;
  visaYesCount: number;
  topFields: Array<{ id: string; code: string; name: string; count: number }>;
}

export interface TrainingListFilters {
  countryCode?: string;
  fieldCode?: string;
  cityOrRegion?: string;
  teachingLang?: string;
  studentVisa?: TriState;
  acceptsNonEu?: TriState;
  ownership?: TrainingOwnership;
  apprenticeship?: "yes" | "no";
  q?: string;
  showInactive?: boolean;
  page: number;
}

export interface TrainingListItem {
  id: string;
  name: string;
  nameEn: string | null;
  countryId: string;
  countryCode: string;
  countryName: string;
  city: string | null;
  region: string | null;
  websiteUrl: string | null;
  teachingLanguages: string[];
  isActive: boolean;
  ownership: TrainingOwnership | null;
  studentVisa: TriState;
  acceptsNonEu: TriState;
  stateRecognised: boolean | null;
  hasApprenticeship: boolean;
  programmesCount: number;
  isFavourite: boolean;
  fields: TrainingRefOption[];
}

export interface TrainingProgrammeItem {
  id: string;
  name: string;
  diplomaName: string | null;
  studyFieldId: string | null;
  studyFieldName: string | null;
  teachingLanguage: string | null;
  tuitionText: string | null;
  durationMonths: number | null;
  eqfLevel: number | null;
  isApprenticeship: boolean | null;
  intakeMonths: number[] | null;
  applicationDeadlineText: string | null;
  isActive: boolean;
}

export interface TrainingCentreDetail {
  id: string;
  name: string;
  nameEn: string | null;
  countryId: string;
  countryCode: string;
  countryName: string;
  city: string | null;
  region: string | null;
  websiteUrl: string | null;
  contactEmail: string | null;
  phone: string | null;
  teachingLanguages: string[];
  notes: string | null;
  source: string | null;
  lastCheckedAt: string | null;
  isActive: boolean;
  isFavourite: boolean;
  ownership: TrainingOwnership | null;
  acceptsNonEu: TriState;
  studentVisa: TriState;
  visaType: string | null;
  visaNotes: string | null;
  stateRecognised: boolean | null;
  recognition: string | null;
  accommodationHelp: boolean | null;
  minimumDiploma: string | null;
  entranceSelection: string | null;
  languageLevel: string | null;
  ageRequirement: string | null;
  sourceUrls: string[];
  lastCheckedOn: string | null;
  relatedUniversity: { id: string; name: string } | null;
  editedByHuman: boolean;
  fields: TrainingRefOption[];
  programmes: TrainingProgrammeItem[];
  openReportCount: number;
  isAdmin: boolean;
}

export interface TrainingPickerOption {
  id: string;
  name: string;
  countryCode: string;
  countryName: string;
  city: string | null;
}

export interface TrainingListResult {
  country: TrainingRefOption | null;
  items: TrainingListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  fields: TrainingRefOption[];
  cityRegionOptions: string[];
  isAdmin: boolean;
}

export type TrainingActionErrorKey =
  | "invalidInput"
  | "forbidden"
  | "notFound"
  | "actionFailed";
