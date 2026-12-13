import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDays,
  daysBetween,
  formatActivityDayLabel,
  formatDate,
  formatDateTime,
  isValidISODate,
  parseISODate,
  relativeDue,
  todayISO,
} from '../src/lib/dates';
import { effectiveContractStatus } from '../src/services/contractService';
import { effectiveStatus } from '../src/services/obligationService';
import { validateObligation } from '../src/components/ObligationForm';
import { validateContract } from '../src/components/ContractForm';
import { buildSeedActivity, buildSeedContracts, buildSeedObligations } from '../src/data/seed';

test('date helpers preserve date-only calendar values without UTC off-by-one shifts', () => {
  const iso = '2026-12-25';
  const parsed = parseISODate(iso);
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 11);
  assert.equal(parsed.getDate(), 25);
  assert.equal(addDays(iso, 1), '2026-12-26');
  assert.equal(daysBetween('2026-12-20', '2026-12-25'), 5);
  assert.equal(isValidISODate('2026-02-30'), false);
  assert.equal(isValidISODate('2026-12-25'), true);
  assert.match(formatDate('2026-12-25'), /Dec 25, 2026/);
  assert.match(formatDateTime('2026-12-25'), /Dec 25, 2026/);
  assert.equal(relativeDue('2026-12-25', '2026-12-25'), 'Due today');
  assert.equal(relativeDue('2026-12-24', '2026-12-25'), '1 day overdue');
  assert.match(todayISO('America/New_York'), /^\d{4}-\d{2}-\d{2}$/);

  // DST boundary transitions & leap year validation
  assert.equal(addDays('2026-03-07', 2), '2026-03-09');
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);
  assert.equal(addDays('2026-10-31', 2), '2026-11-02');
  assert.equal(daysBetween('2026-10-31', '2026-11-02'), 2);
  assert.equal(isValidISODate('2024-02-29'), true);
  assert.equal(isValidISODate('2025-02-29'), false);
  assert.equal(formatActivityDayLabel(new Date().toISOString()), 'Today');
});

test('effectiveContractStatus derives Expired and Expiring Soon while preserving Draft', () => {
  const today = '2026-12-11';
  assert.equal(
    effectiveContractStatus({ status: 'Draft', endDate: '2020-01-01', renewalDate: '2020-01-01' }, today),
    'Draft',
  );
  assert.equal(
    effectiveContractStatus({ status: 'Active', endDate: '2026-12-10', renewalDate: '2026-12-10' }, today),
    'Expired',
  );
  assert.equal(
    effectiveContractStatus({ status: 'Active', endDate: '2027-06-01', renewalDate: '2027-01-10' }, today),
    'Expiring Soon',
  );
  assert.equal(
    effectiveContractStatus({ status: 'Active', endDate: '2027-06-01', renewalDate: '2027-05-01' }, today),
    'Active',
  );
});

test('effectiveStatus never overwrites Completed with Overdue', () => {
  assert.equal(effectiveStatus({ status: 'Completed', dueDate: '2020-01-01' }, '2026-12-11'), 'Completed');
  assert.equal(effectiveStatus({ status: 'Pending', dueDate: '2026-12-10' }, '2026-12-11'), 'Overdue');
  assert.equal(effectiveStatus({ status: 'Overdue', dueDate: '2026-12-20' }, '2026-12-11'), 'Pending');
});

test('validateObligation and validateContract enforce required fields, dates, priority, and status', () => {
  const obErrors = validateObligation({
    title: 'Hi',
    description: '',
    contractId: '',
    vendor: '',
    category: 'Payment',
    dueDate: '2026-02-30',
    reminderDate: '2026-12-30',
    priority: 'Invalid' as never,
    status: 'Invalid' as never,
    assignee: '',
    source: 'Manual',
  });
  assert.ok(obErrors.title);
  assert.ok(obErrors.contractId);
  assert.ok(obErrors.vendor);
  assert.ok(obErrors.dueDate);
  assert.ok(obErrors.priority);
  assert.ok(obErrors.status);
  assert.ok(obErrors.assignee);

  const cErrors = validateContract({
    name: 'AB',
    vendor: '',
    reference: '',
    startDate: '2026-06-01',
    endDate: '2026-05-01',
    renewalDate: '2026-05-01',
    value: -5,
    currency: 'USD',
    status: 'Invalid' as never,
    source: 'Manual',
    notes: '',
  });
  assert.ok(cErrors.name);
  assert.ok(cErrors.vendor);
  assert.ok(cErrors.reference);
  assert.ok(cErrors.endDate);
  assert.ok(cErrors.renewalDate);
  assert.ok(cErrors.value);
  assert.ok(cErrors.status);
});

test('seed demo data contains only Manual source records with consistent links', () => {
  const contracts = buildSeedContracts();
  const obligations = buildSeedObligations();
  const activities = buildSeedActivity();
  const contractIds = new Set(contracts.map((c) => c.id));

  assert.ok(contracts.length >= 3);
  assert.ok(obligations.length >= 8);
  assert.ok(contracts.every((c) => c.source === 'Manual'));
  assert.ok(obligations.every((o) => o.source === 'Manual' && contractIds.has(o.contractId)));
  assert.ok(activities.every((a) => a.source === 'Manual'));
});
