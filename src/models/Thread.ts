import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const threadSchema = new Schema(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    title: { type: String, required: true, trim: true, default: 'New chat' },
    // Which channel the thread originated from. Dashboard queries filter to 'dashboard'
    // so anonymous widget conversations stay out of the operator's thread list.
    source: { type: String, enum: ['dashboard', 'widget'], default: 'dashboard', index: true },
    // Anonymous visitor identifier (from widget localStorage); only set for widget threads.
    visitorId: { type: String },
  },
  { timestamps: true }
);

export type ThreadDocument = InferSchemaType<typeof threadSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const ThreadModel =
  (mongoose.models.Thread as Model<ThreadDocument>) ??
  mongoose.model<ThreadDocument>('Thread', threadSchema);
