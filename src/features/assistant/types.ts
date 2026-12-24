export const STUDENT_NOTE_KINDS = ["pending_action", "fact", "deadline", "risk"] as const;
export type StudentNoteKind = (typeof STUDENT_NOTE_KINDS)[number];

export const REPLY_TEMPLATE_LANGUAGES = ["fr", "en", "ar", "it", "es", "de", "pt", "ro"] as const;
export type ReplyTemplateLanguage = (typeof REPLY_TEMPLATE_LANGUAGES)[number];

export const REPLY_TEMPLATE_CATEGORIES = [
  "general",
  "acceptance",
  "refusal",
  "documents_requested",
  "payment_requested",
  "interview_invitation",
  "visa_update",
  "follow_up",
] as const;

export interface StudentNoteItem {
  id: string;
  kind: StudentNoteKind;
  text: string;
  due_date: string | null;
  source_email_ids: string[];
  edited_by_human: boolean;
  edited_by: string | null;
  updated_at: string;
}

export interface StudentNotesRecord {
  studentId: string;
  items: StudentNoteItem[];
  lastBuiltAt: string | null;
  lastEmailReceivedAt: string | null;
  lastError: string | null;
}

export interface ReplyTemplateItem {
  id: string;
  name: string;
  language: ReplyTemplateLanguage;
  category: string;
  subject: string;
  body: string;
  isActive: boolean;
  updatedAt: string;
}
