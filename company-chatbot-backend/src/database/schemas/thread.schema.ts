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
    // 'call' threads (voice calls) are intentionally left visible in that list.
    source: {
      type: String,
      enum: ['dashboard', 'widget', 'call'],
      default: 'dashboard',
      index: true,
    },
    // Anonymous visitor identifier (from widget localStorage); only set for widget/call threads.
    visitorId: { type: String },
    // Set once a 'call' thread's voice session ends.
    callDurationSeconds: { type: Number },
    callEndReason: {
      type: String,
      enum: ['visitor-ended', 'bot-ended', 'error', 'max-duration'],
    },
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
