import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const documentSchema = new Schema(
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
  { timestamps: true }
);

export type DocumentDocument = InferSchemaType<typeof documentSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const KnowledgeDocumentModel =
  (mongoose.models.KnowledgeDocument as Model<DocumentDocument>) ??
  mongoose.model<DocumentDocument>('KnowledgeDocument', documentSchema);
