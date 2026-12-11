import { Schema, model, type Document } from 'mongoose';
import {
  CONTRACT_STATUSES,
  SOURCES,
  type ContractStatus,
  type RecordSource,
} from '../types/domain';

export interface ContractDoc extends Document {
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
  createdAt: Date;
  updatedAt: Date;
}

const contractSchema = new Schema<ContractDoc>(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    vendor: { type: String, required: true, trim: true },
    reference: { type: String, required: true, trim: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    renewalDate: { type: String, required: true, index: true },
    value: { type: Number, required: true, min: 0, default: 0 },
    currency: { type: String, required: true, trim: true, default: 'USD' },
    status: { type: String, enum: CONTRACT_STATUSES, required: true, default: 'Draft' },
    source: { type: String, enum: SOURCES, required: true, default: 'Manual' },
    notes: { type: String, default: '' },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        if (ret.createdAt instanceof Date) ret.createdAt = ret.createdAt.toISOString();
        if (ret.updatedAt instanceof Date) ret.updatedAt = ret.updatedAt.toISOString();
        delete ret._id;
        return ret;
      },
    },
  },
);

export const ContractModel = model<ContractDoc>('Contract', contractSchema);
