import type { NextFunction, Request, Response } from 'express';
import { ContractModel } from '../models/Contract';
import { ObligationModel } from '../models/Obligation';
import { SettingsModel } from '../models/Settings';
import { recordActivity } from '../services/activityLogger';
import { serializeObligation, todayISODate } from '../services/obligationLogic';
import { AppError } from '../middleware/validate';
import type { CreateObligationInput, UpdateObligationInput } from '../validators/obligationSchema';

async function workspaceToday(): Promise<string> {
  const settings = await SettingsModel.findOne().select('timezone').lean();
  return todayISODate(new Date(), settings?.timezone);
}

export async function listObligations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.contractId === 'string' && req.query.contractId.trim()) {
      filter.contractId = req.query.contractId.trim();
    }
    if (typeof req.query.priority === 'string' && req.query.priority.trim()) {
      filter.priority = req.query.priority.trim();
    }
    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = req.query.category.trim();
    }

    const [docs, today] = await Promise.all([
      ObligationModel.find(filter).sort({ createdAt: -1 }),
      workspaceToday(),
    ]);
    let result = docs.map((d) => serializeObligation(d, today));

    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const targetStatus = req.query.status.trim();
      result = result.filter((o) => o.status === targetStatus);
    }

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getObligationById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const [doc, today] = await Promise.all([
      ObligationModel.findById(req.params.id),
      workspaceToday(),
    ]);
    if (!doc) {
      throw new AppError(404, 'Obligation not found');
    }
    res.status(200).json(serializeObligation(doc, today));
  } catch (err) {
    next(err);
  }
}

export async function createObligation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as CreateObligationInput;
    const isMcp = Boolean(req.isTrustedMcp);
    if (!isMcp && body.source === 'Claude via MCP') {
      throw new AppError(403, 'Only authenticated MCP server requests may set source to "Claude via MCP"');
    }

    const contractExists = await ContractModel.exists({ _id: body.contractId });
    if (!contractExists) {
      throw new AppError(400, 'Referenced contract does not exist');
    }

    const effectiveSource = isMcp ? 'Claude via MCP' : 'Manual';
    const completedAt = body.status === 'Completed' ? new Date().toISOString() : undefined;
    const doc = await ObligationModel.create({
      ...body,
      source: effectiveSource,
      completedAt,
    });

    await recordActivity({
      type: 'obligation_created',
      description: `Created obligation "${doc.title}"`,
      source: effectiveSource,
      entityId: String(doc._id),
    });

    const today = await workspaceToday();
    res.status(201).json(serializeObligation(doc, today));
  } catch (err) {
    next(err);
  }
}

export async function updateObligation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as UpdateObligationInput;
    const isMcp = Boolean(req.isTrustedMcp);
    const existing = await ObligationModel.findById(req.params.id);
    if (!existing) {
      throw new AppError(404, 'Obligation not found');
    }

    if (!isMcp && body.source === 'Claude via MCP' && existing.source !== 'Claude via MCP') {
      throw new AppError(403, 'Only authenticated MCP server requests may set source to "Claude via MCP"');
    }

    if (body.contractId !== undefined) {
      const contractExists = await ContractModel.exists({ _id: body.contractId });
      if (!contractExists) {
        throw new AppError(400, 'Referenced contract does not exist');
      }
    }

    const nextDueDate = body.dueDate ?? existing.dueDate;
    const nextReminderDate = body.reminderDate !== undefined ? body.reminderDate : existing.reminderDate;
    if (nextReminderDate && nextReminderDate > nextDueDate) {
      throw new AppError(400, 'Reminder must be on or before the due date');
    }

    const prevDueDate = existing.dueDate;
    const prevStatus = existing.status;
    const nextStatus = body.status ?? existing.status;
    const activitySource = isMcp ? 'Claude via MCP' : 'Manual';

    existing.set({
      ...body,
      source: !isMcp && existing.source === 'Claude via MCP' ? existing.source : (body.source ?? existing.source),
    });
    if (nextStatus === 'Completed') {
      existing.completedAt = existing.completedAt ?? new Date().toISOString();
    } else {
      existing.completedAt = undefined;
    }

    const updated = await existing.save();

    if (body.dueDate && body.dueDate !== prevDueDate) {
      await recordActivity({
        type: 'due_date_changed',
        description: `Changed due date of "${updated.title}" from ${prevDueDate} to ${body.dueDate}`,
        source: activitySource,
        entityId: String(updated._id),
      });
    } else if (nextStatus === 'Completed' && prevStatus !== 'Completed') {
      await recordActivity({
        type: 'obligation_completed',
        description: `Marked "${updated.title}" as completed`,
        source: activitySource,
        entityId: String(updated._id),
      });
    } else {
      await recordActivity({
        type: 'obligation_updated',
        description: `Updated obligation "${updated.title}"`,
        source: activitySource,
        entityId: String(updated._id),
      });
    }

    const today = await workspaceToday();
    res.status(200).json(serializeObligation(updated, today));
  } catch (err) {
    next(err);
  }
}

export async function completeObligation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const isMcp = Boolean(req.isTrustedMcp);
    const existing = await ObligationModel.findById(req.params.id);
    if (!existing) {
      throw new AppError(404, 'Obligation not found');
    }

    existing.status = 'Completed';
    existing.completedAt = existing.completedAt ?? new Date().toISOString();
    const updated = await existing.save();

    await recordActivity({
      type: 'obligation_completed',
      description: `Marked "${updated.title}" as completed`,
      source: isMcp ? 'Claude via MCP' : 'Manual',
      entityId: String(updated._id),
    });

    const today = await workspaceToday();
    res.status(200).json(serializeObligation(updated, today));
  } catch (err) {
    next(err);
  }
}

export async function deleteObligation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deleted = await ObligationModel.findByIdAndDelete(req.params.id);
    if (!deleted) {
      throw new AppError(404, 'Obligation not found');
    }

    await recordActivity({
      type: 'obligation_deleted',
      description: `Deleted obligation "${deleted.title}"`,
      source: 'Manual',
      entityId: String(deleted._id),
    });

    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
