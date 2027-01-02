export interface DashboardTotals {
  total: number;
  open: number;
  completed: number;
  archived: number;
}

export interface MissingDocsAttentionRow {
  student_id: string;
  full_name: string;
  photo_path?: string | null;
  photo_url?: string | null;
  country_code: string;
  missing_count: number;
  rejected_count: number;
  since_at: string;
}

export interface ExpiringPassportRow {
  student_id: string;
  full_name: string;
  photo_path?: string | null;
  photo_url?: string | null;
  country_code: string;
  passport_expiry: string;
  masked_passport: string | null;
  is_expired: boolean;
}

export interface UnreadyVisaRow {
  student_id: string;
  full_name: string;
  photo_path?: string | null;
  photo_url?: string | null;
  country_code: string;
  visa_type: string;
  status: "open" | "completed" | "archived";
  pending_count: number;
  total_required_count: number;
  created_at: string;
}

export interface OverdueFeeCurrency {
  currency: string;
  owed_minor: number;
}

export interface OverdueFeeRow {
  student_id: string;
  full_name: string;
  photo_path?: string | null;
  photo_url?: string | null;
  country_code: string;
  earliest_paid_on: string;
  days_overdue: number;
  owed_by_currency: OverdueFeeCurrency[];
}

export interface DashboardKpiOwedCurrency {
  currency: string;
  total_owed_minor: number;
  prev_owed_minor: number;
  students_count: number;
}

export interface DashboardKpiMetrics {
  total_prev_month: number;
  completed_this_month: number;
  completed_prev_month: number;
  registrations_sparkline: number[];
  completed_sparkline: number[];
  owed_by_currency: DashboardKpiOwedCurrency[];
}

export interface DashboardNeedsAttention {
  missing_docs_count: number;
  missing_only_count?: number;
  rejected_docs_count?: number;
  missing_docs: MissingDocsAttentionRow[];
  expiring_passports_count: number;
  expiring_passports: ExpiringPassportRow[];
  unready_visas_count: number;
  unready_visas: UnreadyVisaRow[];
  overdue_fees_count: number;
  overdue_fees: OverdueFeeRow[];
}

export interface DashboardCountryCount {
  id: string;
  code: string;
  name: string;
  count: number;
}

export interface DashboardLevelCount {
  id: string;
  code: string;
  name: string;
  count: number;
}

export interface DashboardMonthCount {
  month: string;
  count: number;
}

export interface DashboardEmployeeCount {
  id: string;
  full_name: string;
  is_active: boolean;
  count: number;
}

export interface DashboardApplicationStatusCount {
  status: "preparing" | "submitted" | "accepted" | "refused" | "withdrawn";
  applications_count: number;
  students_count: number;
}

export interface DashboardUniversityCount {
  university_id: string;
  university_name: string;
  country_code: string;
  applications_count: number;
  students_count: number;
}

export interface DashboardApplicationMonthCount {
  month: string;
  applications_count: number;
  students_count: number;
}

export interface DashboardFieldCount {
  field_id: string;
  code: string;
  name: string;
  students_count: number;
  applications_count: number;
}

export interface DashboardFeeMonthCurrency {
  month: string;
  currency: string;
  total_minor: number;
  fees_count: number;
}

export interface DashboardOwedCurrency {
  currency: string;
  total_owed_minor: number;
  students_count: number;
}

export interface DashboardScholarshipCount {
  scholarship_id: string;
  name: string;
  country_code: string | null;
  files_count: number;
  students_count: number;
}

export interface EmployeeDashboardData {
  totals: DashboardTotals;
  kpi?: DashboardKpiMetrics;
  recent_months?: DashboardMonthCount[];
  warning_months: number;
  needs_attention: DashboardNeedsAttention;
}

export interface DashboardStudyPathCount {
  study_path: "university" | "training_center" | "both";
  count: number;
}

export interface DashboardApplicationKindCount {
  kind: "university" | "training_center";
  applications_count: number;
  accepted_count: number;
  refused_count: number;
}

export interface DashboardTrainingCentreCount {
  centre_id: string;
  centre_name: string;
  country_code: string;
  applications_count: number;
  students_count: number;
}

export interface AdminDashboardData extends EmployeeDashboardData {
  by_country: DashboardCountryCount[];
  by_level: DashboardLevelCount[];
  by_study_path?: DashboardStudyPathCount[];
  by_month: DashboardMonthCount[];
  by_employee: DashboardEmployeeCount[];
  applications: {
    by_status: DashboardApplicationStatusCount[];
    by_kind?: DashboardApplicationKindCount[];
    by_university: DashboardUniversityCount[];
    by_training_centre?: DashboardTrainingCentreCount[];
    by_month: DashboardApplicationMonthCount[];
    most_used_fields: DashboardFieldCount[];
    fees_paid_by_month: DashboardFeeMonthCurrency[];
    owed_by_currency: DashboardOwedCurrency[];
  };
  scholarships: DashboardScholarshipCount[];
}

export type DashboardBundle =
  | { role: "admin"; data: AdminDashboardData }
  | { role: "employee"; data: EmployeeDashboardData };
