export type ObligationStatus = 'Pending' | 'In Progress' | 'Completed' | 'Overdue';
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';
export type ObligationCategory =
  | 'Payment'
  | 'Deliverable'
  | 'Notice Period'
  | 'Compliance'
  | 'Renewal'
  | 'Reporting';
export type RecordSource = 'Manual' | 'Claude via MCP';
export type ContractStatus = 'Active' | 'Expiring Soon' | 'Expired' | 'Draft';

export interface Obligation {
  id: string;
  title: string;
  description: string;
  contractId: string;
  vendor: string;
  category: ObligationCategory;
  dueDate: string; // YYYY-MM-DD
  reminderDate: string; // YYYY-MM-DD or ''
  priority: Priority;
  status: ObligationStatus;
  assignee: string;
  source: RecordSource;
  completedAt?: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export type ObligationInput = Omit<Obligation, 'id' | 'createdAt' | 'updatedAt' | 'completedAt'>;

export interface Contract {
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

export type ContractInput = Omit<Contract, 'id' | 'createdAt' | 'updatedAt'>;

export type ActivityType =
  | 'obligation_created'
  | 'obligation_updated'
  | 'obligation_completed'
  | 'obligation_deleted'
  | 'due_date_changed'
  | 'contract_created'
  | 'contract_updated'
  | 'contract_deleted';

export interface Activity {
  id: string;
  type: ActivityType;
  description: string;
  source: RecordSource;
  actor: string;
  timestamp: string; // ISO
  entityId?: string;
}

export interface Settings {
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

export const OBLIGATION_STATUSES: ObligationStatus[] = ['Pending', 'In Progress', 'Completed', 'Overdue'];
export const PRIORITIES: Priority[] = ['Low', 'Medium', 'High', 'Critical'];
export const CATEGORIES: ObligationCategory[] = [
  'Payment',
  'Deliverable',
  'Notice Period',
  'Compliance',
  'Renewal',
  'Reporting',
];
export const CONTRACT_STATUSES: ContractStatus[] = ['Active', 'Expiring Soon', 'Expired', 'Draft'];
export const SOURCES: RecordSource[] = ['Manual', 'Claude via MCP'];
