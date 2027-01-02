import type { StudentsFilterState } from "./search-filters";

export type StudentFileStatus = "open" | "completed" | "archived";
export type StudentStudyPath = "university" | "training_center" | "both";

export type DocumentChecklistStatus =
  | "missing"
  | "received"
  | "to_translate"
  | "translated"
  | "validated"
  | "rejected";

export type PassportExpiryState = "none" | "expired" | "expiring_soon" | "ok";

export type StudentDuplicateReason =
  | "passport"
  | "email"
  | "phone"
  | "name_latin"
  | "name_ar";

export interface StudentCountryOption {
  id: string;
  code: string;
  name: string;
}

export interface StudentLevelOption {
  id: string;
  code: string;
  name: string;
}

export interface StudentStaffOption {
  id: string;
  fullName: string;
}

export interface StudentStudyFieldOption {
  id: string;
  code: string;
  name: string;
}

export interface StudentFormOptions {
  countries: StudentCountryOption[];
  levels: StudentLevelOption[];
  formationProLevelId: string;
  studyFields: StudentStudyFieldOption[];
  staffMembers: StudentStaffOption[];
  defaultCountryId: string;
  todayTunis: string;
  passportWarningMonths: number;
  isAdmin: boolean;
  currentUserId: string;
}

export interface StudentUniversityOption {
  id: string;
  name: string;
}

export interface StudentScholarshipOption {
  id: string;
  name: string;
}

export interface StudentMonthCount {
  month: string;
  count: number;
}

export interface StudentsFilterOptions {
  countries: StudentCountryOption[];
  levels: StudentLevelOption[];
  studyFields: StudentStudyFieldOption[];
  staffMembers: StudentStaffOption[];
  universities: StudentUniversityOption[];
  scholarships: StudentScholarshipOption[];
  years: number[];
}

export interface StudentListItem {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  nameAr: string | null;
  countryCode: string;
  countryName: string;
  levelCode: string;
  levelName: string;
  studyPath: StudentStudyPath;
  assignedToId: string;
  assignedToName: string;
  registeredOn: string;
  status: StudentFileStatus;
  validatedCount: number;
  requiredCount: number;
  passportExpiry: string | null;
  passportExpiryState: PassportExpiryState;
  maskedPassport: string | null;
  photoPath: string | null;
  photoUrl?: string | null;
  canEdit: boolean;
}

export interface StudentListResult {
  items: StudentListItem[];
  totalCount: number;
  monthCounts: StudentMonthCount[];
  page: number;
  pageSize: number;
  totalPages: number;
  tab: "all" | "mine";
  filters: StudentsFilterState;
  filterOptions: StudentsFilterOptions;
  activeCountry: StudentCountryOption | null;
  staffMembers: StudentStaffOption[];
  isAdmin: boolean;
  currentUserId: string;
}

export interface GlobalSearchStudentHit {
  id: string;
  fullName: string;
  nameAr: string | null;
  countryCode: string;
  countryName: string;
  levelName: string;
  status: StudentFileStatus;
  registeredOn: string;
  maskedPassport: string | null;
  photoUrl?: string | null;
}

export interface StudentDetail {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  nameAr: string | null;
  phone: string | null;
  email: string | null;
  applicationEmail: string | null;
  address: string | null;
  passportNumber: string | null;
  passportExpiry: string | null;
  passportExpiryState: PassportExpiryState;
  photoPath: string | null;
  photoUrl: string | null;
  hasIdPhotoImage: boolean;
  countryId: string;
  countryCode: string;
  countryName: string;
  levelId: string;
  levelCode: string;
  levelName: string;
  studyPath: StudentStudyPath;
  formationProNeedsConfirm?: boolean;
  desiredStudyFieldId: string | null;
  desiredStudyFieldName: string | null;
  status: StudentFileStatus;
  registeredOn: string;
  note: string | null;
  assignedToId: string;
  assignedToName: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canEditRegisteredOn: boolean;
  isAdmin: boolean;
  isOwnStudent: boolean;
  staffMembers: StudentStaffOption[];
}

export interface DuplicateStudentMatch {
  id: string;
  fullName: string;
  nameAr: string | null;
  countryCode: string;
  countryName: string;
  levelName: string;
  status: StudentFileStatus;
  reasons: StudentDuplicateReason[];
}
