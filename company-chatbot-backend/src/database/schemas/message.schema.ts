import { Schema, type InferSchemaType, Types } from 'mongoose';

export const MESSAGE_MODEL = 'Message';

// Ported from src/models/Message.ts.
export const messageSchema = new Schema(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    threadId: { type: Schema.Types.ObjectId, ref: 'Thread', required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    source: { type: String, enum: ['dashboard', 'widget'], default: 'dashboard' },
  },
  { timestamps: true },
);

messageSchema.index({ threadId: 1, createdAt: 1 });

export type MessageDocument = InferSchemaType<typeof messageSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};