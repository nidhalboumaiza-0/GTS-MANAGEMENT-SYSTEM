import type { EmailAiCategory, ProposedEmailChange } from "./ai/schemas";

export interface EmailAttachmentMeta {
  name: string;
  contentType: string;
  size: number;
  part: string;
}

export interface AiAttachmentAuditMetaClient {
  read: Array<{ name: string; mime: string; size: number }>;
  skipped: Array<{ name: string; reason: string }>;
  senderClass?: "organisation" | "personal";
  fallbackTextOnly?: boolean;
}

export interface EmailAiMatchCandidateClient {
  studentId: string;
  studentName: string;
  applicationId: string | null;
  universityName: string | null;
  score: number;
  tier: "sure" | "likely" | "weak";
  reasons: string[];
}

export interface EmailAiChangeItem {
  id: string;
  emailId: string;
  studentId: string | null;
  entity: "applications" | "student_tasks" | "student_files" | "university_contacts" | "universities" | "emails";
  entityId: string;
  field: string;
  beforeValue: unknown;
  afterValue: unknown;
  confidence: number;
  model: string;
  appliedBy: "ai" | "staff";
  appliedAt: string;
  undoneAt: string | null;
  undoneByName: string | null;
}

export interface StudentTaskItem {
  id: string;
  studentId: string;
  applicationId: string | null;
  sourceEmailId: string | null;
  taskType: string;
  title: string;
  dueDate: string | null;
  createdByAi: boolean;
  createdByName: string | null;
  doneAt: string | null;
  doneByName: string | null;
  createdAt: string;
}

export interface EmailExtractedFacts {
  programName: string | null;
  amountMinor: number | null;
  currency: string | null;
  documentsList: string[];
  referenceNumber: string | null;
}

export interface EmailListItem {
  id: string;
  imapUid: number | null;
  studentId: string | null;
  studentName: string | null;
  applicationId: string | null;
  universityId?: string | null;
  universityName: string | null;
  matchedBy: string | null;
  sender: string;
  senderName: string | null;
  subject: string;
  receivedAt: string;
  bodyText: string | null;
  bodyPrunedAt: string | null;
  attachments: EmailAttachmentMeta[];
  isRestricted: boolean;
  isRead: boolean;
  summary?: string | null;
  category?: EmailAiCategory | string | null;
  deadline?: string | null;
  urgency?: string | null;
  importance?: number | null;
  importanceReason?: string | null;
  aiMatchStatus?: string | null;
  aiMatchCandidates?: EmailAiMatchCandidateClient[];
  confidence?: number | null;
  modelUsed?: string | null;
  reviewStatus?: string | null;
  aiStatus?: string | null;
  lastError?: string | null;
  dismissReason?: string | null;
  proposedChanges?: ProposedEmailChange[];
  aiChanges?: EmailAiChangeItem[];
  aiAttachmentMeta?: AiAttachmentAuditMetaClient | null;
  extracted?: EmailExtractedFacts | null;
  suggestedDomain?: string | null;
  studentApplications?: Array<{ id: string; universityName: string; programName: string | null; status: string }>;
}

export interface SyncRunRecord {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  uidValidity: string | null;
  lastUid: number | null;
  fetched: number;
  matched: number;
  unmatched: number;
  restricted: number;
  summarised: number;
  failed: number;
  pruned: number;
  status: "running" | "completed" | "not_configured" | "failed";
  error: string | null;
  triggeredByName: string | null;
}

export interface InboxConfigStatus {
  configured: boolean;
  inboxEmailMasked: string | null;
  retentionMonths: number;
}

export const STUDENT_MAIL_FILTERS = ["all", "unread", "todo"] as const;
export type StudentMailFilter = (typeof STUDENT_MAIL_FILTERS)[number];

export interface StudentEmailsBundle {
  items: EmailListItem[];
  /** Email asked for by a link when it is not in `items`. */
  focused: EmailListItem | null;
  /** Emails matching `filter`. */
  total: number;
  /** All emails of the student, whatever the filter. */
  totalAll: number;
  unreadCount: number;
  page: number;
  pageSize: number;
  filter: StudentMailFilter;
  /** The list could not be read: never shown as "no emails". */
  failed: boolean;
  /** Server time, compared with read markers saved since. */
  loadedAt: string;
}

export interface AdminEmailsQueueBundle {
  unmatched: EmailListItem[];
  restricted: EmailListItem[];
  unmatchedTotal: number;
  restrictedTotal: number;
  unmatchedPage: number;
  restrictedPage: number;
  pageSize: number;
}

export interface EmailsToCheckBundle {
  items: EmailListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AssignableStudentOption {
  id: string;
  fullName: string;
  nameAr: string | null;
  applicationEmail: string | null;
  personalEmail: string | null;
  countryCode: string;
}
