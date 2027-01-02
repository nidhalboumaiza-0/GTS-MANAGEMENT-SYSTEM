export interface SuperAdminAgencySummary {
  id: string;
  slug: string;
  name: string;
  saasName: string;
  primaryColor: string;
  defaultLocale: string;
  isActive: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  directorsCount: number;
  employeesCount: number;
  studentsCount: number;
  completedStudentsCount: number;
  applicationsCount: number;
  acceptedApplicationsCount: number;
  visaFilesCount: number;
  scholarshipFilesCount: number;
  portalAccountsCount: number;
  completionRate: number;
}

export interface SuperAdminPersonRow {
  id: string;
  fullName: string;
  role: "admin" | "employee";
  isActive: boolean;
  agencyId: string;
  agencyName: string;
  agencyColor: string;
  assignedStudentsCount: number;
}

export interface SuperAdminStudentRow {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
  agencyId: string;
  agencyName: string;
  agencyColor: string;
  assignedToName: string | null;
  countryCode: string | null;
  countryName: string | null;
  levelName: string | null;
  applicationsCount: number;
  registeredOn: string;
}

export interface SuperAdminSeriesPoint {
  id: string;
  label: string;
  value: number;
}

export interface SuperAdminCountDatum {
  id: string;
  label: string;
  value: number;
  href?: string;
}

export interface SuperAdminCurrencySummary {
  currency: string;
  totalPaid: number;
  totalReceived: number;
  balanceOwed: number;
}

export interface SuperAdminActivityRow {
  id: string;
  action: string;
  entity: string;
  actorName: string | null;
  agencyId: string;
  agencyName: string;
  agencyColor: string;
  createdAt: string;
}

export interface SuperAdminAiSummary {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  offTopicCount: number;
}

export interface SuperAdminCatalogSummary {
  universitiesCount: number;
  trainingCentresCount: number;
  scholarshipsCount: number;
  visaRulesCount: number;
}

export interface SuperAdminUploadsSummary {
  totalFiles: number;
  studentUploads: number;
  staffUploads: number;
}

export interface SuperAdminPlatformTotals {
  agencies: number;
  activeAgencies: number;
  pendingOnboardingAgencies: number;
  directors: number;
  activeDirectors: number;
  employees: number;
  activeEmployees: number;
  students: number;
  openStudents: number;
  completedStudents: number;
  archivedStudents: number;
  applications: number;
  acceptedApplications: number;
  submittedApplications: number;
  preparingApplications: number;
  refusedApplications: number;
  visaFiles: number;
  scholarshipFiles: number;
  portalAccounts: number;
  activePortalAccounts: number;
}

export interface SuperAdminPlatformAnalytics {
  totals: SuperAdminPlatformTotals;
  agencies: SuperAdminAgencySummary[];
  registrationsTrend: SuperAdminSeriesPoint[];
  applicationsTrend: SuperAdminSeriesPoint[];
  studentsByAgency: SuperAdminCountDatum[];
  studentsByStatus: SuperAdminCountDatum[];
  applicationsByStatus: SuperAdminCountDatum[];
  topCountries: SuperAdminCountDatum[];
  studentsByLevel: SuperAdminCountDatum[];
  filesByKind: SuperAdminCountDatum[];
  documentsHealth: SuperAdminCountDatum[];
  financeByCurrency: SuperAdminCurrencySummary[];
  uploads: SuperAdminUploadsSummary;
  catalog: SuperAdminCatalogSummary;
  ai: SuperAdminAiSummary;
  recentActivity: SuperAdminActivityRow[];
}

export interface SuperAdminAgencyDetailData {
  agency: {
    id: string;
    slug: string;
    name: string;
    saas_name: string;
    primary_color: string;
    default_locale: string;
    is_active: boolean;
    onboarding_completed: boolean;
    created_at: string;
  };
  kpis: {
    studentsTotal: number;
    completedStudents: number;
    applicationsTotal: number;
    acceptedApplications: number;
    visaFiles: number;
    scholarshipFiles: number;
    portalAccounts: number;
    completionRate: number;
    totalUploads: number;
    studentUploads: number;
  };
  registrationsTrend: SuperAdminSeriesPoint[];
  studentsByStatus: SuperAdminCountDatum[];
  applicationsByStatus: SuperAdminCountDatum[];
  topCountries: SuperAdminCountDatum[];
  financeByCurrency: SuperAdminCurrencySummary[];
  recentActivity: SuperAdminActivityRow[];
  directors: Array<{ id: string; full_name: string; is_active: boolean; assignedStudentsCount: number }>;
  employees: Array<{ id: string; full_name: string; is_active: boolean; assignedStudentsCount: number }>;
  students: Array<{
    id: string;
    first_name: string;
    last_name: string;
    status: string;
    assignedToName: string | null;
    countryCode: string | null;
    countryName: string | null;
    levelName: string | null;
    applicationsCount: number;
    registered_on: string;
  }>;
}
