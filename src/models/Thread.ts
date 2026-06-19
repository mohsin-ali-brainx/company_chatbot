import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const threadSchema = new Schema(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    title: { type: String, required: true, trim: true, default: 'New chat' },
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
