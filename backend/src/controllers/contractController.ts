import type { NextFunction, Request, Response } from 'express';
import { ContractModel } from '../models/Contract';
import { ObligationModel } from '../models/Obligation';
import { SettingsModel } from '../models/Settings';
import { recordActivity } from '../services/activityLogger';
import { serializeContract } from '../services/contractLogic';
import { todayISODate } from '../services/obligationLogic';
import { AppError } from '../middleware/validate';
import type { CreateContractInput, UpdateContractInput } from '../validators/contractSchema';

async function workspaceToday(): Promise<string> {
  const settings = await SettingsModel.findOne().select('timezone').lean();
  return todayISODate(new Date(), settings?.timezone);
}

export async function listContracts(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const [docs, today] = await Promise.all([
      ContractModel.find().sort({ createdAt: -1 }),
      workspaceToday(),
    ]);
    res.status(200).json(docs.map((d) => serializeContract(d, today)));
  } catch (err) {
    next(err);
  }
}

export async function getContractById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const [doc, today] = await Promise.all([
      ContractModel.findById(req.params.id),
      workspaceToday(),
    ]);
    if (!doc) {
      throw new AppError(404, 'Contract not found');
    }
    res.status(200).json(serializeContract(doc, today));
  } catch (err) {
    next(err);
  }
}

export async function createContract(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as CreateContractInput;
    const isMcp = Boolean(req.isTrustedMcp);
    if (!isMcp && body.source === 'Claude via MCP') {
      throw new AppError(403, 'Only authenticated MCP server requests may set source to "Claude via MCP"');
    }

    const effectiveSource = isMcp ? 'Claude via MCP' : 'Manual';
    const doc = await ContractModel.create({
      ...body,
      source: effectiveSource,
    });

    await recordActivity({
      type: 'contract_created',
      description: `Added contract "${doc.name}" (${doc.reference})`,
      source: effectiveSource,
      entityId: String(doc._id),
    });

    const today = await workspaceToday();
    res.status(201).json(serializeContract(doc, today));
  } catch (err) {
    next(err);
  }
}

export async function updateContract(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as UpdateContractInput;
    const isMcp = Boolean(req.isTrustedMcp);
    const existing = await ContractModel.findById(req.params.id);
    if (!existing) {
      throw new AppError(404, 'Contract not found');
    }

    if (!isMcp && body.source === 'Claude via MCP' && existing.source !== 'Claude via MCP') {
      throw new AppError(403, 'Only authenticated MCP server requests may set source to "Claude via MCP"');
    }

    const nextStartDate = body.startDate ?? existing.startDate;
    const nextEndDate = body.endDate ?? existing.endDate;
    const nextRenewalDate = body.renewalDate ?? existing.renewalDate;

    if (nextEndDate < nextStartDate) {
      throw new AppError(400, 'End date must be on or after the start date');
    }
    if (nextRenewalDate < nextStartDate) {
      throw new AppError(400, 'Renewal date must be on or after the start date');
    }

    existing.set({
      ...body,
      source: !isMcp && existing.source === 'Claude via MCP' ? existing.source : (body.source ?? existing.source),
    });
    const updated = await existing.save();

    await recordActivity({
      type: 'contract_updated',
      description: `Updated contract "${updated.name}"`,
      source: isMcp ? 'Claude via MCP' : 'Manual',
      entityId: String(updated._id),
    });

    const today = await workspaceToday();
    res.status(200).json(serializeContract(updated, today));
  } catch (err) {
    next(err);
  }
}

export async function deleteContract(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const existing = await ContractModel.findById(req.params.id);
    if (!existing) {
      throw new AppError(404, 'Contract not found');
    }

    const linkedCount = await ObligationModel.countDocuments({ contractId: req.params.id });
    if (linkedCount > 0) {
      throw new AppError(
        409,
        `Cannot delete contract while ${linkedCount} obligation${linkedCount === 1 ? '' : 's'} remain linked to it. Reassign or delete linked obligations first.`,
      );
    }

    await existing.deleteOne();

    await recordActivity({
      type: 'contract_deleted',
      description: `Deleted contract "${existing.name}"`,
      source: 'Manual',
      entityId: String(existing._id),
    });

    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
