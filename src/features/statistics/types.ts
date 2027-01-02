export const STATISTICS_TABS = [
  "overview",
  "applications",
  "documents",
  "finance",
  "team",
  "visa_scholarships",
] as const;

export type StatisticsTab = (typeof STATISTICS_TABS)[number];

export const STATISTICS_PRESETS = [
  "this_month",
  "last_3m",
  "last_12m",
  "this_year",
  "custom",
] as const;

export type StatisticsPreset = (typeof STATISTICS_PRESETS)[number];

export const STATISTICS_INSTITUTION_KINDS = ["all", "university", "training_center"] as const;
export type StatisticsInstitutionKind = (typeof STATISTICS_INSTITUTION_KINDS)[number];

export interface StatisticsFilterState {
  tab: StatisticsTab;
  preset: StatisticsPreset;
  start?: string;
  end?: string;
  compare: boolean;
  countryCode?: string;
  levelCode?: string;
  assignedTo?: string;
  institutionKind?: StatisticsInstitutionKind;
}

export interface StatisticsPeriodRange {
  preset: StatisticsPreset;
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
  granularity: "week" | "month";
}

export interface StatisticsFilterOptions {
  countries: Array<{ id: string; code: string; name: string }>;
  levels: Array<{ id: string; code: string; name: string }>;
  staffMembers: Array<{ id: string; fullName: string }>;
}

export interface OverviewStatsData {
  granularity: "week" | "month";
  kpi: {
    current: { registered: number; completed_files: number; applications_sent: number; acceptances: number; visa_granted: number };
    previous: { registered: number; completed_files: number; applications_sent: number; acceptances: number; visa_granted: number } | null;
  };
  registrations_series: Array<{ bucket: string; count: number; previous_count: number | null }>;
  by_country: Array<{ id: string; code: string; name: string; count: number }>;
  by_level: Array<{ id: string; code: string; name: string; count: number }>;
  by_field: Array<{ id: string; code: string; name: string; count: number }>;
  by_study_path?: Array<{ study_path: "university" | "training_center" | "both"; count: number }>;
  funnel: { registered: number; file_complete: number; applied: number; accepted: number; visa_obtained: number };
}

export interface ApplicationsStatsData {
  summary: { total_applications: number; accepted_count: number; refused_count: number; decided_count: number; avg_decision_days: number };
  by_kind?: Array<{ kind: "university" | "training_center"; total_apps: number; accepted_count: number; refused_count: number; decided_count: number }>;
  by_country: Array<{ id: string; code: string; name: string; total_apps: number; accepted_count: number; decided_count: number }>;
  top_universities: Array<{ university_id: string; university_name: string; country_code: string; total_apps: number; accepted_count: number; decided_count: number }>;
  top_centres?: Array<{ centre_id: string; centre_name: string; country_code: string; total_apps: number; accepted_count: number; decided_count: number }>;
  top_domains?: Array<{ id: string; code: string; name: string; total_apps: number; accepted_count: number }>;
  by_month: Array<{ month: string; preparing: number; submitted: number; accepted: number; refused: number; withdrawn: number; total: number }>;
}

export interface DocumentsStatsData {
  avg_complete_days: number;
  waiting_translation_count: number;
  top_missing: Array<{ id: string; code: string; name: string; count: number }>;
  rejected_by_type: Array<{ id: string; code: string; name: string; count: number }>;
  rejection_reasons: Array<{ reason: string; count: number }>;
}

export interface FinanceStatsData {
  monthly_by_currency: Array<{ month: string; currency: string; paid_minor: number; received_minor: number }>;
  ageing_by_currency: Array<{ currency: string; bucket_0_30: number; bucket_31_60: number; bucket_61_90: number; bucket_90_plus: number }>;
  top_owing: Array<{ student_id: string; full_name: string; photo_path: string | null; photo_url?: string | null; country_code: string; currency: string; owed_minor: number; days_oldest: number }>;
}

export interface TeamStatsData {
  members: Array<{ staff_id: string; full_name: string; is_active: boolean; students_count: number; completed_files: number; avg_complete_days: number; applications_sent: number; docs_validated: number }>;
  heatmap: Array<{ day_index: number; hour: number; count: number }>;
}

export interface VisaScholarshipsStatsData {
  visa_by_status: Array<{ status: "open" | "completed" | "archived"; count: number }>;
  visa_by_country: Array<{ id: string; code: string; name: string; total_count: number; open_count: number; completed_count: number }>;
  scholarships: Array<{ scholarship_id: string; name: string; country_code: string | null; total_files: number; open_count: number; completed_count: number }>;
}

export interface StatisticsPageBundle {
  isAdmin: boolean;
  filters: StatisticsFilterState;
  range: StatisticsPeriodRange;
  filterOptions: StatisticsFilterOptions;
  overview?: OverviewStatsData;
  applications?: ApplicationsStatsData;
  documents?: DocumentsStatsData;
  finance?: FinanceStatsData;
  team?: TeamStatsData;
  visaScholarships?: VisaScholarshipsStatsData;
}
