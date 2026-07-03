import type { DocumentDocument } from '../database/schemas/document.schema';
import type { KnowledgeDocument } from '../common/types/dto';

// Ported from src/lib/documents/serialize.ts.
export function toKnowledgeDocument(document: DocumentDocument): KnowledgeDocument {
  return {
    id: document._id.toString(),
    companyId: document.companyId.toString(),
    filename: document.filename,
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes,
    status: document.status,
    errorMessage: document.errorMessage ?? undefined,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}