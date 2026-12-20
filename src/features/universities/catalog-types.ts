export type CatalogSuggestionEntityType = "university" | "program" | "scholarship" | "visa_rule";
export type CatalogSuggestionStatus = "pending" | "conflict" | "accepted" | "refused";

export interface UniversityContactItem {
  id: string;
  universityId: string | null;
  office: string | null;
  personName: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  emailDomain: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  timesSeen: number;
  sourceEmailId: string | null;
  sourceEmailStudentId: string | null;
  aiChangeId: string | null;
  canUndoAi: boolean;
  createdByAi: boolean;
  isActive: boolean;
}

export interface CatalogSuggestionSourceEmail {
  id: string;
  studentId: string | null;
  subject: string | null;
  receivedAt: string;
}

export interface CatalogSuggestionItem {
  id: string;
  entityType: CatalogSuggestionEntityType;
  entityId: string;
  entityName: string;
  entityHref: string | null;
  entityDeleted?: boolean;
  field: string;
  oldValue: unknown;
  newValue: unknown;
  status: CatalogSuggestionStatus;
  timesSeen: number;
  sourceEmails: CatalogSuggestionSourceEmail[];
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
}
