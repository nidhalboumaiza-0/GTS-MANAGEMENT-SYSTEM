export interface NotificationItem {
  id: string;
  studentId: string | null;
  emailId: string | null;
  taskId: string | null;
  type: string;
  title: string;
  body: string | null;
  link: string;
  isImportant: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsSummary {
  items: NotificationItem[];
  unreadCount: number;
}
