export interface PinnedFact {
  id: string;
  label: string;
  value: string;
  kind: "student" | "task" | "decision" | "date" | "amount" | "ref" | "note";
}

export interface ChatSourceLink {
  label: string;
  href: string;
  kind: "student" | "university" | "email" | "statistics" | "form";
}

export interface ChatToolTraceItem {
  toolName: string;
  status: "done" | "error";
  summaryLine: string;
  entityIds: string[];
}

export interface ChatEmailDraftCard {
  kind: "email_draft";
  recipient: string;
  language: "fr" | "en" | "ar";
  subject: string;
  body: string;
  sourceEmailId?: string | null;
  isNoReply?: boolean;
}

export interface ChatPdfFormCard {
  kind: "pdf_form";
  templateId: string;
  templateName: string;
  studentId: string;
  answeredCount: number;
  totalQuestions: number;
  missingCount: number;
  warningsCount: number;
  previewHref: string;
}

export interface ChatStatsCard {
  kind: "stats";
  title: string;
  rows: Array<{ label: string; value: string; sampleSize?: number; tooSmall?: boolean }>;
}

export interface ChatStudentChoiceCard {
  kind: "student_choices";
  title: string;
  choices: Array<{ id: string; label: string; href: string }>;
}

export type ChatStructuredCard = ChatEmailDraftCard | ChatPdfFormCard | ChatStatsCard | ChatStudentChoiceCard;

export interface ChatThreadSummary {
  id: string;
  title: string;
  studentId: string | null;
  studentName: string | null;
  summary: string | null;
  summaryUntilMessageId: string | null;
  pinned: PinnedFact[];
  contextTokens: number;
  lastCompactedAt: string | null;
  isCompacting: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface ChatMessageItem {
  id: string;
  threadId: string;
  role: "user" | "assistant" | "system";
  content: string;
  toolCalls: ChatToolTraceItem[];
  sources: ChatSourceLink[];
  cardData: ChatStructuredCard[] | null;
  isInterrupted: boolean;
  createdAt: string;
}

export interface ChatCompactionResult {
  foldedCount: number;
  keptCount: number;
  tokensBefore: number;
  tokensAfter: number;
  tokensSaved: number;
  summary: string;
  summaryUntilMessageId?: string | null;
  pinned?: PinnedFact[];
  skipped?: "busy" | "nothing_to_compact" | "failed";
  error?: string;
}
