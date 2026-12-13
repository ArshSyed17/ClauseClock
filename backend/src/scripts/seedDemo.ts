import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { ActivityModel } from '../models/Activity';
import { ContractModel } from '../models/Contract';
import { ObligationModel } from '../models/Obligation';
import { DEFAULT_SETTINGS, SettingsModel } from '../models/Settings';
import { todayISODate } from '../services/obligationLogic';

dotenv.config();

function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

async function run(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const forceProd = args.has('--force');
  const reset = args.has('--reset');

  if (process.env.NODE_ENV === 'production' && !forceProd) {
    console.error('Refusing to seed demo data in NODE_ENV=production without --force.');
    process.exit(1);
  }

  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri || (!mongoUri.startsWith('mongodb://') && !mongoUri.startsWith('mongodb+srv://'))) {
    console.error('Valid MONGODB_URI is required in backend/.env before running seed:demo.');
    process.exit(1);
  }

  await connectDatabase(mongoUri);

  try {
    const [existingContracts, existingObligations] = await Promise.all([
      ContractModel.countDocuments(),
      ObligationModel.countDocuments(),
    ]);

    if ((existingContracts > 0 || existingObligations > 0) && !reset) {
      console.log(
        `Database already has ${existingContracts} contracts and ${existingObligations} obligations. Pass --reset to replace with demo data.`,
      );
      return;
    }

    if (reset) {
      await Promise.all([
        ObligationModel.deleteMany({}),
        ContractModel.deleteMany({}),
        ActivityModel.deleteMany({}),
      ]);
    }

    const settings =
      (await SettingsModel.findOne()) ?? (await SettingsModel.create(DEFAULT_SETTINGS));
    const today = todayISODate(new Date(), settings.timezone);

    const contracts = await ContractModel.insertMany([
      {
        name: 'Master Services Agreement',
        vendor: 'Northwind Cloud',
        reference: 'MSA-2026-014',
        startDate: addDaysISO(today, -340),
        endDate: addDaysISO(today, 25),
        renewalDate: addDaysISO(today, 25),
        value: 184000,
        currency: 'USD',
        status: 'Expiring Soon',
        source: 'Manual',
        notes: 'Managed cloud hosting and platform support. 60-day notice required to avoid auto-renewal.',
      },
      {
        name: 'Enterprise Software License',
        vendor: 'Veridian Software',
        reference: 'ESL-2025-088',
        startDate: addDaysISO(today, -327),
        endDate: addDaysISO(today, 38),
        renewalDate: addDaysISO(today, 38),
        value: 96500,
        currency: 'USD',
        status: 'Expiring Soon',
        source: 'Manual',
        notes: 'Annual seat-based license for 140 users. Price uplift capped at 5% on renewal.',
      },
      {
        name: 'Headquarters Office Lease',
        vendor: 'Harborview Properties',
        reference: 'LSE-2023-003',
        startDate: addDaysISO(today, -670),
        endDate: addDaysISO(today, 62),
        renewalDate: addDaysISO(today, 62),
        value: 412000,
        currency: 'USD',
        status: 'Active',
        source: 'Manual',
        notes: 'Floors 4-5, 18,000 sq ft. Option to renew for 36 months with advance written notice.',
      },
      {
        name: 'Managed Security Services',
        vendor: 'Sentinel Cyber',
        reference: 'SEC-2026-021',
        startDate: addDaysISO(today, -225),
        endDate: addDaysISO(today, 140),
        renewalDate: addDaysISO(today, 140),
        value: 78000,
        currency: 'USD',
        status: 'Active',
        source: 'Manual',
        notes: '24/7 SOC monitoring, quarterly penetration testing, and incident response retainer.',
      },
    ]);

    const [msa, esl, lease, sec] = contracts;

    const obligations = await ObligationModel.insertMany([
      {
        title: 'Submit SOC 2 evidence package',
        description: 'Provide updated SOC 2 Type II evidence to Sentinel Cyber for annual attestation.',
        contractId: sec._id,
        vendor: sec.vendor,
        category: 'Compliance',
        dueDate: addDaysISO(today, -3),
        reminderDate: addDaysISO(today, -10),
        priority: 'Critical',
        status: 'In Progress',
        assignee: 'Priya Nair',
        source: 'Manual',
      },
      {
        title: 'Provide insurance certificate to landlord',
        description: 'Updated certificate of insurance naming Harborview Properties as additional insured.',
        contractId: lease._id,
        vendor: lease.vendor,
        category: 'Compliance',
        dueDate: addDaysISO(today, -9),
        reminderDate: addDaysISO(today, -16),
        priority: 'High',
        status: 'Pending',
        assignee: 'Sofia Rossi',
        source: 'Manual',
      },
      {
        title: 'Pay monthly cloud hosting invoice',
        description: 'Monthly invoice for managed cloud hosting under Net-30 terms.',
        contractId: msa._id,
        vendor: msa.vendor,
        category: 'Payment',
        dueDate: addDaysISO(today, 2),
        reminderDate: addDaysISO(today, -3),
        priority: 'High',
        status: 'Pending',
        assignee: 'Alex Morgan',
        source: 'Manual',
      },
      {
        title: 'Quarterly SLA performance review',
        description: 'Review uptime and incident metrics with Northwind Cloud account manager.',
        contractId: msa._id,
        vendor: msa.vendor,
        category: 'Reporting',
        dueDate: addDaysISO(today, 6),
        reminderDate: addDaysISO(today, 1),
        priority: 'Medium',
        status: 'Pending',
        assignee: 'Daniel Ortiz',
        source: 'Manual',
      },
      {
        title: 'Penetration test report acceptance',
        description: 'Review and sign off on Q4 penetration testing findings.',
        contractId: sec._id,
        vendor: sec.vendor,
        category: 'Deliverable',
        dueDate: addDaysISO(today, 11),
        reminderDate: addDaysISO(today, 4),
        priority: 'High',
        status: 'In Progress',
        assignee: 'Priya Nair',
        source: 'Manual',
      },
      {
        title: 'Serve notice of non-renewal decision',
        description: 'Notice window for Northwind Cloud auto-renewal. Decision must be finalized before cut-off.',
        contractId: msa._id,
        vendor: msa.vendor,
        category: 'Notice Period',
        dueDate: addDaysISO(today, 16),
        reminderDate: addDaysISO(today, 8),
        priority: 'Critical',
        status: 'Pending',
        assignee: 'Alex Morgan',
        source: 'Manual',
      },
      {
        title: 'Negotiate Veridian renewal pricing',
        description: 'Hold seat uplift under the 5% cap and evaluate 20 additional licenses.',
        contractId: esl._id,
        vendor: esl.vendor,
        category: 'Renewal',
        dueDate: addDaysISO(today, 24),
        reminderDate: addDaysISO(today, 14),
        priority: 'High',
        status: 'In Progress',
        assignee: 'Priya Nair',
        source: 'Manual',
      },
      {
        title: 'Annual license seat true-up report',
        description: 'Provide active seat count to Veridian Software ahead of renewal.',
        contractId: esl._id,
        vendor: esl.vendor,
        category: 'Reporting',
        dueDate: addDaysISO(today, 30),
        reminderDate: addDaysISO(today, 20),
        priority: 'Low',
        status: 'Pending',
        assignee: 'Marcus Chen',
        source: 'Manual',
      },
      {
        title: 'Pay prior month hosting invoice',
        description: 'Monthly hosting invoice settled.',
        contractId: msa._id,
        vendor: msa.vendor,
        category: 'Payment',
        dueDate: addDaysISO(today, -14),
        reminderDate: addDaysISO(today, -20),
        priority: 'High',
        status: 'Completed',
        assignee: 'Alex Morgan',
        source: 'Manual',
        completedAt: `${addDaysISO(today, -15)}T15:30:00.000Z`,
      },
      {
        title: 'Deliver onboarding documentation',
        description: 'Vendor supplied admin and user onboarding guides.',
        contractId: esl._id,
        vendor: esl.vendor,
        category: 'Deliverable',
        dueDate: addDaysISO(today, -25),
        reminderDate: addDaysISO(today, -30),
        priority: 'Low',
        status: 'Completed',
        assignee: 'Daniel Ortiz',
        source: 'Manual',
        completedAt: `${addDaysISO(today, -26)}T11:00:00.000Z`,
      },
    ]);

    const nowMs = Date.now();
    const ago = (mins: number) => new Date(nowMs - mins * 60_000).toISOString();

    await ActivityModel.insertMany([
      ...contracts.map((c, idx) => ({
        type: 'contract_created',
        description: `Added contract "${c.name}" (${c.reference})`,
        source: 'Manual',
        actor: settings.profileName || 'Alex Morgan',
        timestamp: ago(300 + idx * 45),
        entityId: String(c._id),
      })),
      ...obligations.slice(0, 6).map((o, idx) => ({
        type: 'obligation_created',
        description: `Created obligation "${o.title}"`,
        source: 'Manual',
        actor: settings.profileName || 'Alex Morgan',
        timestamp: ago(40 + idx * 25),
        entityId: String(o._id),
      })),
      {
        type: 'obligation_completed',
        description: `Marked "${obligations[8].title}" as completed`,
        source: 'Manual',
        actor: settings.profileName || 'Alex Morgan',
        timestamp: ago(15),
        entityId: String(obligations[8]._id),
      },
    ]);

    console.log(
      `Seeded ${contracts.length} contracts, ${obligations.length} obligations, and ${contracts.length + 7} activity entries.`,
    );
  } finally {
    await disconnectDatabase();
  }
}

run().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Demo seed failed: ${message}`);
  process.exit(1);
});
