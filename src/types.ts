export type IssueType = 'task' | 'bug' | 'issue';
export type IssueStatus = 'draft' | 'todo' | 'in_progress' | 'blocked' | 'done';
export type IssuePriority = 'low' | 'medium' | 'high' | 'critical';

export type UserRole = 'Admin' | 'Manager' | 'Developer';

export type IssueLinkType = 'blocks' | 'blocked_by' | 'is_blocked_by' | 'relates_to';

export interface IssueLink {
  id: string;
  type: IssueLinkType;
  targetIssueId: string;
}

export interface Issue {
  id: string;
  title: string;
  description: string | null;
  type: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  assigneeUid: string | null;
  assigneeName: string | null;
  assigneePhoto: string | null;
  reporterUid: string;
  reporterName: string;
  reporterPhoto: string | null;
  delay_cause: string | null;
  dueDate?: string | null;
  deadlineNotified?: boolean;
  links?: IssueLink[];
  order?: number;
  voiceNoteUrl?: string | null;
  assignedAt?: string | null;
  totalLoggedHours?: number;
  created_at: string;
  updated_at: string;
}

export interface NotificationPreferences {
  notifyOnAssign: boolean;
  notifyOnStatusChange: boolean;
  notifyOnComment: boolean;
  notifyOnDeadline: boolean;
  emailNotificationsEnabled?: boolean;
  emailOnAssign?: boolean;
  emailOnStatusChange?: boolean;
  emailOnComment?: boolean;
  emailOnDeadline?: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  notificationEmail?: string | null;
  photoURL: string | null;
  role?: UserRole;
  preferences?: NotificationPreferences;
  tutorialCompleted?: boolean;
  tutorialStep?: number;
}

export interface EmailLogEntry {
  id: string;
  to: string;
  recipientName?: string;
  subject: string;
  previewText?: string;
  type: 'assignment' | 'status_change' | 'comment' | 'deadline' | 'test';
  issueId?: string;
  issueTitle?: string;
  sentAt: string;
  timestamp?: string;
  previewUrl?: string | null;
  status: 'sent' | 'simulated' | 'failed';
}

export interface ActivityFieldChange {
  field: string;
  label: string;
  from?: string | null;
  to?: string | null;
}

export interface ActivityLog {
  id: string;
  issueId: string;
  userId: string;
  userName: string;
  userPhoto: string | null;
  action: string;
  details: string;
  changes?: ActivityFieldChange[];
  commentText?: string | null;
  timestamp: string;
}

export interface Comment {
  id: string;
  issueId: string;
  userId: string;
  userName: string;
  userPhoto: string | null;
  text: string;
  timestamp: string;
}

export interface TimeLog {
  id: string;
  issueId: string;
  userId: string;
  userName: string;
  userPhoto: string | null;
  hours: number;
  note?: string | null;
  date: string;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  linkToIssueId?: string;
  timestamp: string;
}

export type CreateIssuePayload = Omit<Issue, 'id' | 'created_at' | 'updated_at' | 'deadlineNotified'>;

export interface BulkUpdatePayload {
  ids: string[];
  status?: IssueStatus;
  priority?: IssuePriority;
  assignee?: string;
}

export interface FilterOptions {
  search: string;
  assignee: string;
  reporter: string;
  status: string;
  priority: string;
  type: string;
  startDate: string;
  endDate: string;
}
