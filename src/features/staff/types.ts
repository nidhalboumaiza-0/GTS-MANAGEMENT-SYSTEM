export type StaffRole = "admin" | "employee";

export interface StaffMember {
  id: string;
  fullName: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  mustChangePassword: boolean;
  studentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StaffStudentSummary {
  id: string;
  fullName: string;
  status: "open" | "completed" | "archived";
  countryCode: string;
  countryName: string;
  levelName: string;
  registeredOn: string;
}

export interface ReassignCandidate {
  id: string;
  fullName: string;
  role: StaffRole;
}

export interface StaffDetailData {
  member: StaffMember;
  assignedStudents: StaffStudentSummary[];
  activeCandidates: ReassignCandidate[];
}
