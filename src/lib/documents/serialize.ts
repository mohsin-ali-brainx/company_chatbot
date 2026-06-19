import type { DocumentDocument } from '@/models/Document';
import type { KnowledgeDocument } from '@/types';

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
