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
    source: { type: String, enum: ['dashboard', 'widget', 'call'], default: 'dashboard' },
    // OpenAI Realtime conversation item id, for idempotent transcript persistence
    // (a retried POST for the same turn must not double-insert). Only set for calls.
    externalTurnId: { type: String },
  },
  { timestamps: true },
);

messageSchema.index({ threadId: 1, createdAt: 1 });
// `sparse` on a COMPOUND index only excludes docs missing ALL indexed fields —
// since threadId is always present, plain `sparse` would still index every
// ordinary chat message (with externalTurnId implicitly null) and collide on
// {threadId, null} as soon as a thread has more than one such message. A
// partialFilterExpression scoped to docs that actually have externalTurnId
// set is the correct way to make this unique constraint call-only.
messageSchema.index(
  { threadId: 1, externalTurnId: 1 },
  { unique: true, partialFilterExpression: { externalTurnId: { $exists: true } } },
);

export type MessageDocument = InferSchemaType<typeof messageSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};