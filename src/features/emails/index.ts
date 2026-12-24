export type {
  AdminEmailsQueueBundle,
  AssignableStudentOption,
  EmailAiChangeItem,
  EmailAttachmentMeta,
  EmailListItem,
  EmailsToCheckBundle,
  InboxConfigStatus,
  StudentEmailsBundle,
  StudentTaskItem,
  SyncRunRecord,
} from "./types";

export type { EmailAiCategory, ProposedChangeKind, ProposedEmailChange } from "./ai/schemas";

export {
  assignEmailToStudentAction,
  searchStudentsForAssignAction,
  triggerManualSyncAction,
} from "./actions";

export {
  acceptEmailToCheckAction,
  createStudentTaskAction,
  dismissEmailToCheckAction,
  toggleStudentTaskAction,
  undoEmailAiChangeAction,
} from "./ai/actions";

export { AdminEmailsView } from "./components/admin-emails-view";
export { EmailsToCheckView } from "./components/emails-to-check-view";
export { InboxSyncView } from "./components/inbox-sync-view";
export { studentEmailHref } from "./mail-params";
export { StudentEmailsTab, StudentUnreadCount } from "./components/student-emails-tab";
export { StudentTasksCard } from "./components/student-tasks-card";
