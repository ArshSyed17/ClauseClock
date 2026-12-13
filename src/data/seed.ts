import type {
  Activity,
  Contract,
  Obligation,
  ObligationCategory,
  ObligationStatus,
  Priority,
  RecordSource,
  Settings,
} from '../types';
import { addDays, todayISO } from '../lib/dates';

/**
 * Seed data is generated relative to "today" so the demo always looks current:
 * overdue items are really overdue, renewals are really upcoming, etc.
 * This module is a demonstration layer only and is replaced by the backend later.
 */

export const TEAM = ['Alex Morgan', 'Priya Nair', 'Daniel Ortiz', 'Sofia Rossi', 'Marcus Chen'];

type ContractRow = [
  id: string,
  name: string,
  vendor: string,
  reference: string,
  startOffset: number,
  endOffset: number,
  renewalOffset: number,
  value: number,
  status: Contract['status'],
  source: RecordSource,
  notes: string,
];

const contractRows: ContractRow[] = [
  ['c-001', 'Master Services Agreement', 'Northwind Cloud', 'MSA-2024-014', -341, 24, 24, 184000, 'Expiring Soon', 'Manual', 'Managed cloud hosting and platform support. 60-day notice required to avoid auto-renewal.'],
  ['c-002', 'Enterprise Software License', 'Veridian Software', 'ESL-2023-088', -692, 38, 38, 96500, 'Expiring Soon', 'Manual', 'Annual seat-based license for 140 users. Price uplift capped at 5% on renewal.'],
  ['c-003', 'Headquarters Office Lease', 'Harborview Properties', 'LSE-2022-003', -1033, 62, 62, 412000, 'Active', 'Manual', 'Floors 4-5, 18,000 sq ft. Option to renew for 36 months with 180 days notice.'],
  ['c-004', 'Managed Security Services', 'Sentinel Cyber', 'SEC-2025-021', -320, 45, 45, 78000, 'Expiring Soon', 'Manual', '24/7 SOC monitoring, quarterly penetration testing and incident response retainer.'],
  ['c-005', 'Marketing Retainer', 'Brightline Agency', 'MKT-2025-009', -287, 78, 78, 54000, 'Active', 'Manual', 'Monthly retainer covering content, paid media and reporting.'],
  ['c-006', 'Payroll & HRIS Subscription', 'Paystream', 'HRS-2024-052', -350, 15, 15, 42800, 'Expiring Soon', 'Manual', 'Payroll processing and HR platform. Renewal quote requested.'],
  ['c-007', 'Freight & Logistics Agreement', 'Meridian Freight', 'LOG-2025-017', -165, 200, 200, 133000, 'Active', 'Manual', 'Regional freight with SLA on delivery windows and damage claims.'],
  ['c-008', 'Cyber Liability Insurance', 'Aldridge Underwriters', 'INS-2026-004', -55, 310, 310, 67500, 'Active', 'Manual', 'USD 5M aggregate limit. Annual security attestation required.'],
  ['c-009', 'Data Processing Addendum', 'Lumen Analytics', 'DPA-2026-011', -80, 285, 150, 28000, 'Active', 'Manual', 'GDPR-aligned DPA. Sub-processor changes require 30 days notice.'],
  ['c-010', 'Legal Counsel Retainer', 'Fenwick & Cole LLP', 'LGL-2024-006', -745, -20, -20, 36000, 'Expired', 'Manual', 'Retainer lapsed. Pending decision whether to renew or move to hourly billing.'],
  ['c-011', 'Equipment Lease Agreement', 'Corvus Leasing', 'EQP-2026-DRAFT', 10, 740, 700, 61200, 'Draft', 'Manual', 'Draft terms for laptop refresh program. Awaiting legal review.'],
  ['c-012', 'Telecom & Connectivity', 'Pulsewave Communications', 'TEL-2025-033', -240, 490, 400, 31400, 'Active', 'Manual', 'Business fibre and SIP trunking with 99.95% uptime SLA.'],
];

type ObRow = [
  title: string,
  contractIdx: number,
  category: ObligationCategory,
  dueOffset: number,
  priority: Priority,
  status: ObligationStatus,
  assignee: number,
  source: RecordSource,
  description: string,
];

const M = 'Manual' as const;
const H = 'Manual' as const;

const obRows: ObRow[] = [
  // ---- Overdue (4) ----
  ['Submit SOC 2 evidence package', 3, 'Compliance', -3, 'Critical', 'In Progress', 1, M, 'Provide updated SOC 2 Type II evidence to the security vendor for the annual attestation.'],
  ['Pay Q4 consulting invoice', 9, 'Payment', -6, 'High', 'Pending', 0, H, 'Settle the final retainer invoice before the contract close-out.'],
  ['Return signed amendment no. 2', 1, 'Deliverable', -9, 'Medium', 'Pending', 2, M, 'Countersigned amendment must be returned to avoid delay in new pricing.'],
  ['Provide insurance certificate to landlord', 2, 'Compliance', -14, 'High', 'In Progress', 3, H, 'Updated certificate of insurance naming the landlord as additional insured.'],

  // ---- Due this month (12) ----
  ['Pay December hosting invoice', 0, 'Payment', 0, 'High', 'Pending', 0, H, 'Monthly invoice for managed cloud hosting. Net-30 terms.'],
  ['Submit renewal intent notice', 5, 'Notice Period', 2, 'Critical', 'In Progress', 1, M, 'Written notice of intent to renew or terminate must reach Paystream before the cut-off.'],
  ['Quarterly SLA performance review', 0, 'Reporting', 3, 'Medium', 'Pending', 2, H, 'Review uptime and incident metrics with Northwind account manager.'],
  ['Deliver Q4 campaign performance report', 4, 'Deliverable', 5, 'Medium', 'In Progress', 3, H, 'Agency to supply paid media and content performance report.'],
  ['Pay annual license fee instalment 2', 1, 'Payment', 7, 'High', 'Pending', 0, M, 'Second instalment of the annual enterprise license fee.'],
  ['Sub-processor change notification window closes', 8, 'Compliance', 9, 'Medium', 'Pending', 4, M, 'Last day to object to Lumen sub-processor changes under the DPA.'],
  ['Renew cyber liability attestation', 7, 'Compliance', 12, 'High', 'Pending', 4, H, 'Annual security controls attestation required by underwriter.'],
  ['Review freight volume commitment', 6, 'Reporting', 14, 'Low', 'Pending', 2, H, 'Check minimum monthly volume commitment against actual shipments.'],
  ['Penetration test report acceptance', 3, 'Deliverable', 16, 'High', 'In Progress', 1, M, 'Review and sign off on Q4 penetration testing findings.'],
  ['Pay December marketing retainer', 4, 'Payment', 18, 'Medium', 'Pending', 0, H, 'Monthly retainer payment to Brightline.'],
  ['Landlord operating expense reconciliation', 2, 'Reporting', 19, 'Medium', 'Pending', 3, H, 'Review annual OPEX reconciliation statement and dispute any variance.'],
  ['Year-end telecom usage audit', 11, 'Compliance', 20, 'Low', 'Pending', 4, H, 'Verify billed lines and usage against contracted tariffs.'],

  // ---- Completed (14) ----
  ['Pay November hosting invoice', 0, 'Payment', -11, 'High', 'Completed', 0, H, 'Monthly hosting invoice.'],
  ['Annual DPA review with Lumen', 8, 'Compliance', -20, 'Medium', 'Completed', 4, M, 'Review of data protection addendum and annex of processing activities.'],
  ['Pay Q3 insurance premium', 7, 'Payment', -25, 'High', 'Completed', 0, H, 'Quarterly instalment of cyber liability premium.'],
  ['Deliver onboarding documentation', 1, 'Deliverable', -30, 'Low', 'Completed', 2, H, 'Vendor to provide admin and user onboarding guides.'],
  ['Approve Q3 security report', 3, 'Reporting', -35, 'Medium', 'Completed', 1, M, 'Sign off on Q3 SOC monitoring report.'],
  ['Pay November marketing retainer', 4, 'Payment', -40, 'Medium', 'Completed', 0, H, 'Monthly retainer payment.'],
  ['Freight SLA breach claim filing', 6, 'Notice Period', -44, 'High', 'Completed', 2, H, 'Claim filed within the 45-day window for delayed shipments.'],
  ['Pay October hosting invoice', 0, 'Payment', -41, 'High', 'Completed', 0, H, 'Monthly hosting invoice.'],
  ['Annual HRIS data export', 5, 'Deliverable', -48, 'Low', 'Completed', 3, H, 'Export employee records for the annual audit.'],
  ['Pay legal retainer final instalment', 9, 'Payment', -52, 'Medium', 'Completed', 0, H, 'Final retainer instalment before expiry.'],
  ['Telecom SLA credit request', 11, 'Reporting', -57, 'Low', 'Completed', 4, M, 'Service credit requested for the September outage.'],
  ['Lease option notice review', 2, 'Notice Period', -62, 'Medium', 'Completed', 3, H, 'Reviewed renewal option timeline with counsel.'],
  ['Approve equipment lease draft schedule', 10, 'Deliverable', -8, 'Low', 'Completed', 1, M, 'Reviewed draft schedule of leased equipment.'],
  ['Pay Q3 license instalment', 1, 'Payment', -70, 'High', 'Completed', 0, H, 'First instalment of annual license fee.'],

  // ---- Upcoming (18) ----
  ['Serve notice of non-renewal decision', 0, 'Notice Period', 24, 'Critical', 'Pending', 0, M, '60-day notice window for Northwind auto-renewal. Decision must be made before this date.'],
  ['Negotiate Veridian renewal pricing', 1, 'Renewal', 28, 'High', 'In Progress', 1, M, 'Seek to hold uplift under the 5% cap and add 20 seats.'],
  ['Pay January hosting invoice', 0, 'Payment', 31, 'High', 'Pending', 0, H, 'Monthly invoice for managed cloud hosting.'],
  ['Pay January marketing retainer', 4, 'Payment', 36, 'Medium', 'Pending', 0, H, 'Monthly retainer payment to Brightline.'],
  ['Sentinel renewal decision', 3, 'Renewal', 38, 'High', 'Pending', 1, M, 'Decide on scope for the next term of managed security services.'],
  ['Submit annual headcount update to Paystream', 5, 'Reporting', 42, 'Low', 'Pending', 3, H, 'Annual headcount true-up for HR platform billing.'],
  ['Lease renewal option notice deadline', 2, 'Notice Period', 52, 'Critical', 'Pending', 0, M, 'Written notice to exercise the 36-month renewal option, 180 days before expiry.'],
  ['Q1 insurance premium instalment', 7, 'Payment', 58, 'High', 'Pending', 0, H, 'Quarterly instalment of cyber liability premium.'],
  ['Review marketing agency renewal', 4, 'Renewal', 66, 'Medium', 'Pending', 3, H, 'Assess performance and decide on retainer renewal.'],
  ['Annual penetration test scheduling', 3, 'Deliverable', 71, 'Medium', 'Pending', 4, M, 'Confirm testing window and scope with Sentinel.'],
  ['Freight carrier performance scorecard', 6, 'Reporting', 78, 'Low', 'Pending', 2, H, 'Quarterly scorecard review against contractual SLAs.'],
  ['Data deletion certificate from Lumen', 8, 'Compliance', 85, 'Medium', 'Pending', 4, M, 'Obtain deletion certificate for decommissioned datasets.'],
  ['Equipment lease signature deadline', 10, 'Deliverable', 92, 'High', 'Pending', 1, M, 'Execute equipment lease agreement once legal review completes.'],
  ['Telecom contract price benchmark', 11, 'Reporting', 99, 'Low', 'Pending', 2, H, 'Benchmark connectivity pricing ahead of renewal.'],
  ['Annual license true-up report', 1, 'Reporting', 105, 'Medium', 'Pending', 2, H, 'Provide active seat count for annual true-up.'],
  ['Insurance renewal broker meeting', 7, 'Renewal', 118, 'Medium', 'Pending', 4, H, 'Pre-renewal meeting to review coverage and exclusions.'],
  ['Pay Q1 consulting retainer', 9, 'Payment', 124, 'Low', 'Pending', 0, H, 'Retainer payment if the legal arrangement is renewed.'],
  ['DPA annex update review', 8, 'Compliance', 133, 'Low', 'Pending', 4, M, 'Annual review of the DPA annexes with Lumen.'],
];

export function buildSeedContracts(): Contract[] {
  const today = todayISO();
  const stamp = new Date().toISOString();
  return contractRows.map((r) => ({
    id: r[0],
    name: r[1],
    vendor: r[2],
    reference: r[3],
    startDate: addDays(today, r[4]),
    endDate: addDays(today, r[5]),
    renewalDate: addDays(today, r[6]),
    value: r[7],
    currency: 'USD',
    status: r[8],
    source: r[9],
    notes: r[10],
    createdAt: stamp,
    updatedAt: stamp,
  }));
}

export function buildSeedObligations(): Obligation[] {
  const today = todayISO();
  const now = Date.now();
  return obRows.map((r, i) => {
    const contract = contractRows[r[1]];
    const dueDate = addDays(today, r[3]);
    const created = new Date(now - (i + 3) * 3600_000 * 7).toISOString();
    const completed = r[5] === 'Completed';
    return {
      id: `o-${String(i + 1).padStart(3, '0')}`,
      title: r[0],
      description: r[8],
      contractId: contract[0],
      vendor: contract[2],
      category: r[2],
      dueDate,
      reminderDate: addDays(dueDate, r[4] === 'Critical' ? -10 : -5),
      priority: r[4],
      status: r[5],
      assignee: TEAM[r[6]],
      source: r[7],
      completedAt: completed ? `${addDays(dueDate, -1)}T12:00:00.000Z` : undefined,
      createdAt: created,
      updatedAt: created,
    };
  });
}

const ago = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();

export function buildSeedActivity(): Activity[] {
  return [
    { id: 'a-01', type: 'obligation_created', description: 'Created obligation "Sentinel renewal decision"', source: 'Manual', actor: 'Priya Nair', timestamp: ago(12), entityId: 'o-031' },
    { id: 'a-02', type: 'contract_created', description: 'Added contract "Equipment Lease Agreement" (EQP-2026-DRAFT)', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(48), entityId: 'c-011' },
    { id: 'a-03', type: 'obligation_completed', description: 'Marked "Pay November hosting invoice" as completed', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(95), entityId: 'o-015' },
    { id: 'a-04', type: 'due_date_changed', description: 'Changed due date of "Submit renewal intent notice" to a nearer date', source: 'Manual', actor: 'Priya Nair', timestamp: ago(160), entityId: 'o-006' },
    { id: 'a-05', type: 'obligation_updated', description: 'Updated priority of "Submit SOC 2 evidence package" to Critical', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(230), entityId: 'o-001' },
    { id: 'a-06', type: 'obligation_created', description: 'Created obligation "Negotiate Veridian renewal pricing"', source: 'Manual', actor: 'Priya Nair', timestamp: ago(420), entityId: 'o-043' },
    { id: 'a-07', type: 'contract_updated', description: 'Updated contract "Managed Security Services" renewal terms', source: 'Manual', actor: 'Daniel Ortiz', timestamp: ago(600), entityId: 'c-004' },
    { id: 'a-08', type: 'obligation_created', description: 'Created obligation "Serve notice of non-renewal decision"', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(1300), entityId: 'o-029' },
    { id: 'a-09', type: 'obligation_completed', description: 'Marked "Annual DPA review with Lumen" as completed', source: 'Manual', actor: 'Marcus Chen', timestamp: ago(1700), entityId: 'o-016' },
    { id: 'a-10', type: 'contract_created', description: 'Added contract "Data Processing Addendum" (DPA-2026-011)', source: 'Manual', actor: 'Marcus Chen', timestamp: ago(2600), entityId: 'c-009' },
    { id: 'a-11', type: 'obligation_updated', description: 'Reassigned "Provide insurance certificate to landlord" to Sofia Rossi', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(3100), entityId: 'o-004' },
    { id: 'a-12', type: 'due_date_changed', description: 'Changed due date of "Lease renewal option notice deadline"', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(4400), entityId: 'o-035' },
    { id: 'a-13', type: 'obligation_completed', description: 'Marked "Approve Q3 security report" as completed', source: 'Manual', actor: 'Priya Nair', timestamp: ago(5800), entityId: 'o-019' },
    { id: 'a-14', type: 'obligation_created', description: 'Created obligation "Pay Q4 consulting invoice"', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(7200), entityId: 'o-002' },
    { id: 'a-15', type: 'contract_updated', description: 'Marked "Legal Counsel Retainer" as expired', source: 'Manual', actor: 'Alex Morgan', timestamp: ago(9800), entityId: 'c-010' },
  ];
}

export const DEFAULT_SETTINGS: Settings = {
  workspaceName: 'Acme Technologies',
  industry: 'Software & Services',
  timezone: 'America/New_York',
  fiscalYearStart: 'January',
  profileName: 'Alex Morgan',
  profileEmail: 'alex.morgan@acmetech.com',
  profileRole: 'Administrator',
  profileTitle: 'Head of Operations',
  notifications: {
    emailDigest: true,
    dueSoon: true,
    overdue: true,
    renewals: true,
    mcpActivity: false,
    reminderLeadDays: 7,
  },
};
