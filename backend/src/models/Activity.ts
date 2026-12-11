import { Schema, model, type Document } from 'mongoose';
import {
  ACTIVITY_TYPES,
  SOURCES,
  type ActivityType,
  type RecordSource,
} from '../types/domain';

export interface ActivityDoc extends Document {
  type: ActivityType;
  description: string;
  source: RecordSource;
  actor: string;
  timestamp: string;
  entityId?: string;
}

const activitySchema = new Schema<ActivityDoc>(
  {
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    description: { type: String, required: true, trim: true },
    source: { type: String, enum: SOURCES, required: true, default: 'Manual' },
    actor: { type: String, required: true, trim: true, default: 'Alex Morgan' },
    timestamp: {
      type: String,
      required: true,
      default: () => new Date().toISOString(),
      index: true,
    },
    entityId: { type: String, required: false },
  },
  {
    versionKey: false,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        if (ret.entityId === undefined || ret.entityId === null) {
          delete ret.entityId;
        }
        delete ret._id;
        return ret;
      },
    },
  },
);

export const ActivityModel = model<ActivityDoc>('Activity', activitySchema);
