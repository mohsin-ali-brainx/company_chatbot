import { Schema, type InferSchemaType, Types } from 'mongoose';

// Mongo model name kept as 'KnowledgeDocument' to match existing collections.
export const KNOWLEDGE_DOCUMENT_MODEL = 'KnowledgeDocument';

// Ported from src/models/Document.ts.
export const documentSchema = new Schema(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    filename: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true },
    openaiFileId: { type: String, default: '' },
    sizeBytes: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'ready', 'failed'],
      default: 'pending',
      index: true,
    },
    errorMessage: { type: String, default: null },
  },
  { timestamps: true },
);

export type DocumentDocument = InferSchemaType<typeof documentSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};