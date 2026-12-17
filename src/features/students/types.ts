export type StudentFileStatus = "open" | "completed" | "archived";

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

export interface StudentFormOptions {
  countries: StudentCountryOption[];
  levels: StudentLevelOption[];
  staffMembers: StudentStaffOption[];
  defaultCountryId: string;
  todayTunis: string;
  passportWarningMonths: number;
  isAdmin: boolean;
  currentUserId: string;
}

export interface StudentListItem {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  nameAr: string | null;
  countryCode: string;
  countryName: string;
  levelName: string;
  assignedToId: string;
  assignedToName: string;
  registeredOn: string;
  status: StudentFileStatus;
  validatedCount: number;
  requiredCount: number;
  passportExpiry: string | null;
  passportExpiryState: PassportExpiryState;
  canEdit: boolean;
}

export interface StudentListResult {
  items: StudentListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  tab: "all" | "mine";
  activeCountry: StudentCountryOption | null;
  staffMembers: StudentStaffOption[];
  isAdmin: boolean;
  currentUserId: string;
}

export interface StudentChecklistItem {
  id: string;
  documentTypeId: string;
  documentName: string;
  isRequired: boolean;
  needsTranslation: boolean;
  status: DocumentChecklistStatus;
  rejectionReason: string | null;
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
  countryId: string;
  countryCode: string;
  countryName: string;
  levelId: string;
  levelName: string;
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
  checklist: StudentChecklistItem[];
  requiredCount: number;
  validatedCount: number;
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
