# ClauseClock Backend API Testing Guide

Base URL: `http://localhost:5000`

All JSON payloads and responses match the frontend domain types in `src/types/index.ts`. Errors return `{ "message": "...", "errors": [...] }` with appropriate HTTP status codes (`400`, `404`, `409`, `500`).

---

## 1. Health Check

### Success: `GET /health`
```bash
curl -i http://localhost:5000/health
```
Expected: `200 OK`
```json
{
  "status": "ok",
  "service": "clauseclock-backend",
  "database": "connected",
  "timestamp": "2026-12-11T11:00:00.000Z"
}
```

### 404 Route Handler
```bash
curl -i http://localhost:5000/api/unknown
```
Expected: `404 Not Found`

---

## 2. Contracts

### Create Contract (Success): `POST /api/contracts`
```bash
curl -i -X POST http://localhost:5000/api/contracts \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Master Services Agreement",
    "vendor": "Northwind Cloud",
    "reference": "MSA-2026-001",
    "startDate": "2026-01-01",
    "endDate": "2026-12-31",
    "renewalDate": "2026-11-30",
    "value": 120000,
    "currency": "USD",
    "status": "Active",
    "source": "Manual",
    "notes": "60-day notice required for non-renewal."
  }'
```
Expected: `201 Created` returning the `Contract` JSON with `id`, `createdAt`, and `updatedAt`.

### Create Contract (Invalid Input)
```bash
curl -i -X POST http://localhost:5000/api/contracts \
  -H "Content-Type: application/json" \
  -d '{
    "name": "MS",
    "vendor": "",
    "reference": "",
    "startDate": "2026-06-01",
    "endDate": "2026-05-01",
    "renewalDate": "2026-05-01",
    "value": -50,
    "status": "InvalidStatus"
  }'
```
Expected: `400 Bad Request` with Zod validation errors.

### List Contracts: `GET /api/contracts`
```bash
curl -i http://localhost:5000/api/contracts
```
Expected: `200 OK` returning `Contract[]`.

### Get Contract by ID: `GET /api/contracts/:id`
```bash
curl -i http://localhost:5000/api/contracts/<CONTRACT_ID>
```
- Valid ID: `200 OK` returning `Contract`
- Non-existent ObjectId: `404 Not Found`
- Invalid ObjectId (e.g. `abc`): `400 Bad Request`

### Update Contract (Success & Invalid): `PUT /api/contracts/:id`
```bash
curl -i -X PUT http://localhost:5000/api/contracts/<CONTRACT_ID> \
  -H "Content-Type: application/json" \
  -d '{
    "value": 135000,
    "status": "Expiring Soon"
  }'
```
- Invalid empty body `{}` or `endDate < startDate`: `400 Bad Request`.

### Delete Contract: `DELETE /api/contracts/:id`
```bash
curl -i -X DELETE http://localhost:5000/api/contracts/<CONTRACT_ID>
```
Expected: `204 No Content`.

---

## 3. Obligations

### Create Obligation (Success): `POST /api/obligations`
*(Replace `<CONTRACT_ID>` with an existing Contract `id`)*
```bash
curl -i -X POST http://localhost:5000/api/obligations \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Pay December hosting invoice",
    "description": "Net-30 cloud hosting invoice",
    "contractId": "<CONTRACT_ID>",
    "vendor": "Northwind Cloud",
    "category": "Payment",
    "dueDate": "2026-12-28",
    "reminderDate": "2026-12-21",
    "priority": "High",
    "status": "Pending",
    "assignee": "Alex Morgan",
    "source": "Manual"
  }'
```
Expected: `201 Created` returning `Obligation` JSON.

### Create Obligation (Invalid Inputs)
- Non-existent `contractId` (`507f1f77bcf86cd799439011`): `400 Bad Request` (`Referenced contract does not exist`)
- Invalid `contractId` (`bad-id`): `400 Bad Request`
- `reminderDate > dueDate`: `400 Bad Request` (`Reminder must be on or before the due date`)
- Invalid `category`, `priority`, or `status`: `400 Bad Request`

### List Obligations: `GET /api/obligations`
```bash
curl -i http://localhost:5000/api/obligations
```
Expected: `200 OK` returning `Obligation[]` (with `Overdue` calculated dynamically for past due non-completed items).

### Get Obligation by ID: `GET /api/obligations/:id`
```bash
curl -i http://localhost:5000/api/obligations/<OBLIGATION_ID>
```
- Valid ID: `200 OK`
- Non-existent ObjectId: `404 Not Found`
- Invalid ObjectId: `400 Bad Request`

### Update Obligation: `PUT /api/obligations/:id`
```bash
curl -i -X PUT http://localhost:5000/api/obligations/<OBLIGATION_ID> \
  -H "Content-Type: application/json" \
  -d '{
    "priority": "Critical",
    "dueDate": "2026-12-30"
  }'
```
Expected: `200 OK` (and records a `due_date_changed` activity entry).

### Complete Obligation: `PATCH /api/obligations/:id/complete`
```bash
curl -i -X PATCH http://localhost:5000/api/obligations/<OBLIGATION_ID>/complete
```
Expected: `200 OK` with `"status": "Completed"` and `"completedAt"` timestamp (never overwritten with `"Overdue"`).

### Delete Obligation: `DELETE /api/obligations/:id`
```bash
curl -i -X DELETE http://localhost:5000/api/obligations/<OBLIGATION_ID>
```
Expected: `204 No Content`.

---

## 4. Activity Log

### List Activity: `GET /api/activity`
```bash
curl -i http://localhost:5000/api/activity
```
Expected: `200 OK` returning `Activity[]` sorted newest-first, containing entries automatically recorded by create/update/complete/delete operations with `"source": "Manual"`.

---

## 5. Settings

### Get Settings: `GET /api/settings`
```bash
curl -i http://localhost:5000/api/settings
```
Expected: `200 OK` returning the workspace `Settings` object (auto-initialized with defaults on first read).

### Update Settings (Success): `PUT /api/settings`
```bash
curl -i -X PUT http://localhost:5000/api/settings \
  -H "Content-Type: application/json" \
  -d '{
    "workspaceName": "Acme Technologies",
    "notifications": {
      "reminderLeadDays": 14,
      "overdue": true
    }
  }'
```
Expected: `200 OK` returning updated `Settings`.

### Update Settings (Invalid Input)
```bash
curl -i -X PUT http://localhost:5000/api/settings \
  -H "Content-Type: application/json" \
  -d '{
    "profileEmail": "not-an-email",
    "notifications": { "reminderLeadDays": 0 }
  }'
```
Expected: `400 Bad Request`.
