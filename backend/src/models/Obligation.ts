import { Schema, model, type Document, type Types } from 'mongoose';
import {
  CATEGORIES,
  OBLIGATION_STATUSES,
  PRIORITIES,
  SOURCES,
  type ObligationCategory,
  type ObligationStatus,
  type Priority,
  type RecordSource,
} from '../types/domain';

export interface ObligationDoc extends Document {
  title: string;
  description: string;
  contractId: Types.ObjectId;
  vendor: string;
  category: ObligationCategory;
  dueDate: string;
  reminderDate: string;
  priority: Priority;
  status: ObligationStatus;
  assignee: string;
  source: RecordSource;
  completedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const obligationSchema = new Schema<ObligationDoc>(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, default: '' },
    contractId: { type: Schema.Types.ObjectId, ref: 'Contract', required: true, index: true },
    vendor: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORIES, required: true },
    dueDate: { type: String, required: true, index: true },
    reminderDate: { type: String, default: '' },
    priority: { type: String, enum: PRIORITIES, required: true, default: 'Medium' },
    status: { type: String, enum: OBLIGATION_STATUSES, required: true, default: 'Pending' },
    assignee: { type: String, required: true, trim: true },
    source: { type: String, enum: SOURCES, required: true, default: 'Manual' },
    completedAt: { type: String, required: false },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        ret.contractId = ret.contractId ? String(ret.contractId) : '';
        if (ret.createdAt instanceof Date) ret.createdAt = ret.createdAt.toISOString();
        if (ret.updatedAt instanceof Date) ret.updatedAt = ret.updatedAt.toISOString();
        if (ret.completedAt === undefined || ret.completedAt === null) {
          delete ret.completedAt;
        }
        delete ret._id;
        return ret;
      },
    },
  },
);

export const ObligationModel = model<ObligationDoc>('Obligation', obligationSchema);
