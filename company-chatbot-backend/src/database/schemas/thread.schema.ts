import { Schema, type InferSchemaType, Types } from 'mongoose';

export const THREAD_MODEL = 'Thread';

// Ported from src/models/Thread.ts.
export const threadSchema = new Schema(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, default: 'New chat' },
    // Which channel the thread originated from. Dashboard queries exclude 'widget'
    // so anonymous widget conversations stay out of the operator's thread list.
    source: {
      type: String,
      enum: ['dashboard', 'widget'],
      default: 'dashboard',
      index: true,
    },
    // Anonymous visitor identifier (from widget localStorage); only set for widget threads.
    visitorId: { type: String },
  },
  { timestamps: true },
);

// Matches ThreadsService.list ({companyId, source:{$ne:'widget'}} sorted by
// updatedAt) and the analytics service's {companyId, source, createdAt} match —
// only single-field indexes existed before, forcing a scan-then-sort.
threadSchema.index({ companyId: 1, source: 1, updatedAt: -1 });
threadSchema.index({ companyId: 1, source: 1, createdAt: -1 });

export type ThreadDocument = InferSchemaType<typeof threadSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
