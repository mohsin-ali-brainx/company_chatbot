import { AuthError } from '@/lib/auth/errors';
import { requireApiAuth } from '@/lib/auth/api';
import { connectDB } from '@/lib/db';
import { ingestDocumentToVectorStore } from '@/lib/documents/ingest';
import { toKnowledgeDocument } from '@/lib/documents/serialize';
import { validateDocumentFile } from '@/lib/documents/validation';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import type { ChunkingConfig } from '@/lib/validation/auth';
import { ensureRealVectorStore } from '@/lib/vector-store';
import { CompanyModel, KnowledgeDocumentModel, defaultChunkingConfig } from '@/models';

export async function GET() {
  try {
    const session = await requireApiAuth();
    await connectDB();

    const documents = await KnowledgeDocumentModel.find({ companyId: session.companyId }).sort({
      createdAt: -1,
    });

    return jsonSuccess({
      documents: documents.map(toKnowledgeDocument),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('List documents error:', error);
    return jsonError('Unable to fetch documents', 500);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiAuth();
    await connectDB();

    const company = await CompanyModel.findById(session.companyId);
    if (!company) {
      return jsonError('Company not found', 404);
    }

    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return jsonError('File is required', 400);
    }

    const validationError = validateDocumentFile(file);
    if (validationError) {
      return jsonError(validationError, 400);
    }

    const chunkingConfig: ChunkingConfig = {
      strategy:
        (company.chunkingConfig?.strategy as ChunkingConfig['strategy']) ??
        defaultChunkingConfig.strategy,
      maxChunkSizeTokens:
        company.chunkingConfig?.maxChunkSizeTokens ?? defaultChunkingConfig.maxChunkSizeTokens,
      chunkOverlapTokens:
        company.chunkingConfig?.chunkOverlapTokens ?? defaultChunkingConfig.chunkOverlapTokens,
    };

    const pendingDocument = await KnowledgeDocumentModel.create({
      companyId: session.companyId,
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      status: 'pending',
    });

    const vectorStoreId = await ensureRealVectorStore(company);

    const ingestion = await ingestDocumentToVectorStore({
      vectorStoreId,
      file,
      chunkingConfig,
    });

    pendingDocument.openaiFileId = ingestion.openaiFileId;
    pendingDocument.status = ingestion.status;
    pendingDocument.errorMessage = ingestion.errorMessage ?? null;
    await pendingDocument.save();

    return jsonSuccess({ document: toKnowledgeDocument(pendingDocument) }, 201);
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Upload document error:', error);
    return jsonError('Unable to upload document', 500);
  }
}
