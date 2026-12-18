export interface StudentCredentialSummary {
  hasCredentials: boolean;
  email: string | null;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface RevealedStudentCredential {
  email: string;
  password: string;
}
