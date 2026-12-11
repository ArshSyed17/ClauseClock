export const OBLIGATION_STATUSES = ['Pending', 'In Progress', 'Completed', 'Overdue'] as const;
export type ObligationStatus = (typeof OBLIGATION_STATUSES)[number];

export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CATEGORIES = [
  'Payment',
  'Deliverable',
  'Notice Period',
  'Compliance',
  'Renewal',
  'Reporting',
] as const;
export type ObligationCategory = (typeof CATEGORIES)[number];

export const SOURCES = ['Manual', 'Claude via MCP'] as const;
export type RecordSource = (typeof SOURCES)[number];

export const CONTRACT_STATUSES = ['Active', 'Expiring Soon', 'Expired', 'Draft'] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const ACTIVITY_TYPES = [
  'obligation_created',
  'obligation_updated',
  'obligation_completed',
  'obligation_deleted',
  'due_date_changed',
  'contract_created',
  'contract_updated',
  'contract_deleted',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface ObligationDTO {
  id: string;
  title: string;
  description: string;
  contractId: string;
  vendor: string;
  category: ObligationCategory;
  dueDate: string;
  reminderDate: string;
  priority: Priority;
  status: ObligationStatus;
  assignee: string;
  source: RecordSource;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContractDTO {
  id: string;
  name: string;
  vendor: string;
  reference: string;
  startDate: string;
  endDate: string;
  renewalDate: string;
  value: number;
  currency: string;
  status: ContractStatus;
  source: RecordSource;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityDTO {
  id: string;
  type: ActivityType;
  description: string;
  source: RecordSource;
  actor: string;
  timestamp: string;
  entityId?: string;
}

export interface SettingsDTO {
  workspaceName: string;
  industry: string;
  timezone: string;
  fiscalYearStart: string;
  profileName: string;
  profileEmail: string;
  profileRole: string;
  profileTitle: string;
  notifications: {
    emailDigest: boolean;
    dueSoon: boolean;
    overdue: boolean;
    renewals: boolean;
    mcpActivity: boolean;
    reminderLeadDays: number;
  };
}
