import type { AppLocale } from "@/i18n/routing";

export interface ConfigCountry {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ConfigLevel {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ConfigDocumentType {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ConfigRequirement {
  id: string;
  countryId: string;
  levelId: string;
  documentTypeId: string;
  needsTranslation: boolean;
}

export interface MatrixDocumentState {
  documentTypeId: string;
  required: boolean;
  needsTranslation: boolean;
}

export type CopyRequirementsMode = "add" | "replace";
export type CopyRequirementsScope =
  | "country_level"
  | "same_country_level"
  | "whole_country";

export interface CopyTargetPair {
  countryId: string;
  levelId: string | null;
}

export interface CopyDocChange {
  documentType: ConfigDocumentType;
  needsTranslation: boolean;
  previousNeedsTranslation?: boolean;
}

export interface CopyTargetPreview {
  country: ConfigCountry;
  level: ConfigLevel;
  added: CopyDocChange[];
  removed: CopyDocChange[];
  translationChanges: CopyDocChange[];
  openStudentsCount: number;
  hasChanges: boolean;
}

export interface RequirementsMatrixData {
  countries: ConfigCountry[];
  levels: ConfigLevel[];
  documentTypes: ConfigDocumentType[];
  requirements: ConfigRequirement[];
  openCountsByPair: Record<string, number>;
}

export interface AgencySettings {
  summaryLanguage: AppLocale;
  passportExpiryWarningMonths: number;
  emailRetentionMonths: number;
  emailSyncStartDays: number;
  aiDailyLimitPerUser: number;
  aiMonthlyBudgetUsd: number;
  aiChatDailyLimitPerUser: number;
  aiChatMaxAnswerTokens: number;
  aiChatMaxDraftTokens: number;
  aiChatMemoryLimitTokens: number;
  catalogWebsiteCheckEnabled: boolean;
  studentPortalEnabled: boolean;
  studentPortalAllowFiles: boolean;
  studentPortalAllowPayments: boolean;
  studentPortalContactText: string;
}

export function getConfigLocalizedName(
  item: { nameFr: string; nameEn: string; nameAr: string },
  locale: AppLocale,
): string {
  if (locale === "fr") return item.nameFr;
  if (locale === "ar") return item.nameAr;
  return item.nameEn;
}
