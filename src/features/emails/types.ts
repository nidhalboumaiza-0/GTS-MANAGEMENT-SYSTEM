export interface EmailAttachmentMeta {
  name: string;
  contentType: string;
  size: number;
  part: string;
}

export interface EmailListItem {
  id: string;
  imapUid: number | null;
  studentId: string | null;
  studentName: string | null;
  applicationId: string | null;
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

export interface StudentEmailsBundle {
  items: EmailListItem[];
  total: number;
  unreadCount: number;
  page: number;
  pageSize: number;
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

export interface AssignableStudentOption {
  id: string;
  fullName: string;
  nameAr: string | null;
  applicationEmail: string | null;
  personalEmail: string | null;
  countryCode: string;
}
