import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import dotenv from 'dotenv';
import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/config/db';
import { ActivityModel } from '../src/models/Activity';
import { ContractModel } from '../src/models/Contract';
import { ObligationModel } from '../src/models/Obligation';
import { effectiveContractStatus } from '../src/services/contractLogic';
import { effectiveStatus, todayISODate } from '../src/services/obligationLogic';
import { createContractSchema, updateContractSchema } from '../src/validators/contractSchema';
import { createObligationSchema, updateObligationSchema } from '../src/validators/obligationSchema';
import { updateSettingsSchema } from '../src/validators/settingsSchema';

dotenv.config();

async function withServer(fn: (baseUrl: string) => Promise<void>): Promise<void> {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('effectiveStatus derives Overdue dynamically without overwriting Completed', () => {
  const today = '2026-12-11';
  assert.equal(effectiveStatus('Pending', '2026-12-10', today), 'Overdue');
  assert.equal(effectiveStatus('In Progress', '2026-12-10', today), 'Overdue');
  assert.equal(effectiveStatus('Completed', '2026-12-01', today), 'Completed');
  assert.equal(effectiveStatus('Pending', '2026-12-11', today), 'Pending');
  assert.equal(effectiveStatus('Overdue', '2026-12-15', today), 'Pending');

  // Timezone-aware calendar date check (prevents UTC midnight shift)
  const utcLateNight = new Date('2026-12-12T03:00:00.000Z');
  assert.equal(todayISODate(utcLateNight, 'America/New_York'), '2026-12-11');
  assert.equal(todayISODate(utcLateNight, 'Asia/Kolkata'), '2026-12-12');

  // Contract status derivation preserves Draft and calculates Expired / Expiring Soon
  assert.equal(effectiveContractStatus('Draft', '2020-01-01', '2020-01-01', today), 'Draft');
  assert.equal(effectiveContractStatus('Active', '2026-12-10', '2026-12-10', today), 'Expired');
  assert.equal(effectiveContractStatus('Active', '2027-06-01', '2027-01-15', today), 'Expiring Soon');
  assert.equal(effectiveContractStatus('Active', '2027-06-01', '2027-05-01', today), 'Active');
});

test('Zod obligation validation accepts valid payload and rejects invalid inputs', () => {
  const validId = '507f1f77bcf86cd799439011';
  const ok = createObligationSchema.safeParse({
    title: 'Pay Q1 hosting invoice',
    description: 'Monthly cloud hosting invoice',
    contractId: validId,
    vendor: 'Northwind Cloud',
    category: 'Payment',
    dueDate: '2026-12-30',
    reminderDate: '2026-12-23',
    priority: 'High',
    status: 'Pending',
    assignee: 'Alex Morgan',
    source: 'Manual',
  });
  assert.equal(ok.success, true);

  assert.equal(
    createObligationSchema.safeParse({
      title: 'Hi',
      contractId: 'not-an-object-id',
      vendor: '',
      category: 'InvalidCategory',
      dueDate: '2026-02-30',
      reminderDate: '2026-12-31',
      priority: 'Urgent',
      status: 'Pending',
      assignee: 'Alex Morgan',
    }).success,
    false,
  );

  assert.equal(
    createObligationSchema.safeParse({
      title: 'Valid title',
      contractId: validId,
      vendor: 'Northwind Cloud',
      category: 'Payment',
      dueDate: '2026-12-20',
      reminderDate: '2026-12-25',
      priority: 'High',
      status: 'Pending',
      assignee: 'Alex Morgan',
    }).success,
    false,
  );

  assert.equal(updateObligationSchema.safeParse({}).success, false);
});

test('Zod contract and settings validation checks dates, numbers, and enums', () => {
  const ok = createContractSchema.safeParse({
    name: 'Master Services Agreement',
    vendor: 'Northwind Cloud',
    reference: 'MSA-2026-001',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    renewalDate: '2026-11-30',
    value: 50000,
    currency: 'USD',
    status: 'Active',
    source: 'Manual',
    notes: '',
  });
  assert.equal(ok.success, true);

  assert.equal(
    createContractSchema.safeParse({
      name: 'MSA',
      vendor: 'Northwind',
      reference: 'MSA-1',
      startDate: '2026-06-01',
      endDate: '2026-05-01',
      renewalDate: '2026-05-01',
      value: -10,
      status: 'Unknown',
    }).success,
    false,
  );

  assert.equal(updateContractSchema.safeParse({}).success, false);
  assert.equal(
    updateSettingsSchema.safeParse({
      profileEmail: 'not-an-email',
      notifications: { reminderLeadDays: 0 },
    }).success,
    false,
  );
});

test('HTTP routes: health, 404, malformed JSON, invalid IDs, and Zod 400 responses', async () => {
  await withServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const healthBody = (await healthRes.json()) as { status: string; service: string };
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.service, 'clauseclock-backend');

    const notFoundRes = await fetch(`${baseUrl}/api/non-existent`);
    assert.equal(notFoundRes.status, 404);

    const badJsonRes = await fetch(`${baseUrl}/api/contracts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    assert.equal(badJsonRes.status, 400);

    const badContractIdRes = await fetch(`${baseUrl}/api/contracts/invalid-id`);
    assert.equal(badContractIdRes.status, 400);

    const badObligationIdRes = await fetch(`${baseUrl}/api/obligations/invalid-id/complete`, {
      method: 'PATCH',
    });
    assert.equal(badObligationIdRes.status, 400);

    const invalidCreateContractRes = await fetch(`${baseUrl}/api/contracts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'X' }),
    });
    assert.equal(invalidCreateContractRes.status, 400);

    const invalidCreateObligationRes = await fetch(`${baseUrl}/api/obligations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'X' }),
    });
    assert.equal(invalidCreateObligationRes.status, 400);

    const invalidSettingsRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profileEmail: 'bad-email' }),
    });
    assert.equal(invalidSettingsRes.status, 400);

    const badMcpSecretRes = await fetch(`${baseUrl}/api/contracts`, {
      method: 'GET',
      headers: { 'x-mcp-secret': 'wrong-secret' },
    });
    assert.ok(badMcpSecretRes.status === 403 || badMcpSecretRes.status === 503);

    const dbUnavailableRes = await fetch(`${baseUrl}/api/contracts`);
    assert.equal(dbUnavailableRes.status, 503);
  });
});

const mongoUri = process.env.MONGODB_URI?.trim() ?? '';
const hasMongoUri =
  mongoUri.startsWith('mongodb://') || mongoUri.startsWith('mongodb+srv://');

test('MongoDB integration: full CRUD, completion, activity log, and settings', async (t) => {
  if (!hasMongoUri) {
    t.skip('MONGODB_URI is not configured with a valid mongodb:// or mongodb+srv:// URI');
    return;
  }

  await connectDatabase(mongoUri);
  const createdContractIds: string[] = [];
  const createdObligationIds: string[] = [];

  try {
    await withServer(async (baseUrl) => {
      // 1. Create contract
      const contractRes = await fetch(`${baseUrl}/api/contracts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'API Test MSA',
          vendor: 'Test Vendor LLC',
          reference: `TEST-${Date.now()}`,
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          renewalDate: '2026-12-01',
          value: 25000,
          currency: 'USD',
          status: 'Active',
          source: 'Manual',
          notes: 'Created by integration test',
        }),
      });
      assert.equal(contractRes.status, 201);
      const contract = (await contractRes.json()) as { id: string; name: string };
      createdContractIds.push(contract.id);

      // 2. List & get contract
      const contractsRes = await fetch(`${baseUrl}/api/contracts`);
      assert.equal(contractsRes.status, 200);
      const getContractRes = await fetch(`${baseUrl}/api/contracts/${contract.id}`);
      assert.equal(getContractRes.status, 200);

      // 3. Update contract
      const updateContractRes = await fetch(`${baseUrl}/api/contracts/${contract.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: 30000 }),
      });
      assert.equal(updateContractRes.status, 200);

      // 4. Reject obligation referencing non-existent contract
      const missingContractOb = await fetch(`${baseUrl}/api/obligations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Orphan obligation',
          description: '',
          contractId: '507f1f77bcf86cd799439011',
          vendor: 'Test Vendor LLC',
          category: 'Payment',
          dueDate: '2026-12-20',
          reminderDate: '',
          priority: 'Medium',
          status: 'Pending',
          assignee: 'Alex Morgan',
          source: 'Manual',
        }),
      });
      assert.equal(missingContractOb.status, 400);

      // 4b. Unauthenticated request cannot spoof source "Claude via MCP"
      const spoofContractRes = await fetch(`${baseUrl}/api/contracts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Spoofed MCP Contract',
          vendor: 'Test Vendor LLC',
          reference: `SPOOF-${Date.now()}`,
          startDate: '2026-01-01',
          endDate: '2027-01-01',
          renewalDate: '2026-12-01',
          value: 1000,
          currency: 'USD',
          status: 'Active',
          source: 'Claude via MCP',
          notes: '',
        }),
      });
      assert.equal(spoofContractRes.status, 403);

      // 5. Create obligation with past dueDate -> dynamically Overdue
      const obRes = await fetch(`${baseUrl}/api/obligations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'API Test Invoice',
          description: 'Test obligation',
          contractId: contract.id,
          vendor: 'Test Vendor LLC',
          category: 'Payment',
          dueDate: '2020-01-15',
          reminderDate: '2020-01-10',
          priority: 'High',
          status: 'Pending',
          assignee: 'Alex Morgan',
          source: 'Manual',
        }),
      });
      assert.equal(obRes.status, 201);
      const ob = (await obRes.json()) as { id: string; status: string };
      createdObligationIds.push(ob.id);
      assert.equal(ob.status, 'Overdue');

      // 6. List, get, update, complete, delete obligation
      assert.equal((await fetch(`${baseUrl}/api/obligations`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/api/obligations/${ob.id}`)).status, 200);

      const updateObRes = await fetch(`${baseUrl}/api/obligations/${ob.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'API Test Invoice Updated' }),
      });
      assert.equal(updateObRes.status, 200);

      const completeObRes = await fetch(`${baseUrl}/api/obligations/${ob.id}/complete`, {
        method: 'PATCH',
      });
      assert.equal(completeObRes.status, 200);
      const completedOb = (await completeObRes.json()) as { status: string; completedAt?: string };
      assert.equal(completedOb.status, 'Completed');
      assert.ok(completedOb.completedAt);

      // Cannot delete contract while linked obligation still exists
      const blockedDeleteContractRes = await fetch(`${baseUrl}/api/contracts/${contract.id}`, {
        method: 'DELETE',
      });
      assert.equal(blockedDeleteContractRes.status, 409);

      const deleteObRes = await fetch(`${baseUrl}/api/obligations/${ob.id}`, {
        method: 'DELETE',
      });
      assert.equal(deleteObRes.status, 204);

      const deleteContractRes = await fetch(`${baseUrl}/api/contracts/${contract.id}`, {
        method: 'DELETE',
      });
      assert.equal(deleteContractRes.status, 204);

      // 6b. Trusted MCP header creates Claude via MCP record & activity when secret matches
      const secret = process.env.MCP_INTERNAL_SECRET?.trim();
      if (secret) {
        const mcpContractRes = await fetch(`${baseUrl}/api/contracts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-mcp-secret': secret,
          },
          body: JSON.stringify({
            name: 'Trusted MCP Contract',
            vendor: 'Test Vendor LLC',
            reference: `MCP-AUTH-${Date.now()}`,
            startDate: '2026-01-01',
            endDate: '2027-01-01',
            renewalDate: '2026-12-01',
            value: 5000,
            currency: 'USD',
            status: 'Active',
            source: 'Claude via MCP',
            notes: '',
          }),
        });
        assert.equal(mcpContractRes.status, 201);
        const mcpContract = (await mcpContractRes.json()) as { id: string; source: string };
        createdContractIds.push(mcpContract.id);
        assert.equal(mcpContract.source, 'Claude via MCP');

        await fetch(`${baseUrl}/api/contracts/${mcpContract.id}`, { method: 'DELETE' });
      }

      // 7. Activity & Settings
      const activityRes = await fetch(`${baseUrl}/api/activity`);
      assert.equal(activityRes.status, 200);
      const activities = (await activityRes.json()) as Array<{ entityId?: string; source: string }>;
      const matched = activities.filter((a) => a.entityId === ob.id || a.entityId === contract.id);
      assert.ok(matched.length >= 2);
      assert.ok(matched.every((a) => a.source === 'Manual'));

      const settingsGetRes = await fetch(`${baseUrl}/api/settings`);
      assert.equal(settingsGetRes.status, 200);
      const settingsPutRes = await fetch(`${baseUrl}/api/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications: { reminderLeadDays: 7 } }),
      });
      assert.equal(settingsPutRes.status, 200);
    });
  } finally {
    await ObligationModel.deleteMany({ _id: { $in: createdObligationIds } });
    await ContractModel.deleteMany({ _id: { $in: createdContractIds } });
    await ActivityModel.deleteMany({
      entityId: { $in: [...createdObligationIds, ...createdContractIds] },
    });
    await disconnectDatabase();
  }
});
