import { AuthError } from '@/lib/auth/errors';
import { requireApiAuth } from '@/lib/auth/api';
import { companyResourceFilter } from '@/lib/auth/scope';
import { connectDB } from '@/lib/db';
import { removeDocumentFromVectorStore } from '@/lib/documents/ingest';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { CompanyModel, KnowledgeDocumentModel } from '@/models';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireApiAuth();
    const { id } = await context.params;
    await connectDB();

    const documentFilter = companyResourceFilter(session.companyId, id);
    if (!documentFilter) {
      return jsonError('Invalid document id', 400);
    }

    const document = await KnowledgeDocumentModel.findOne(documentFilter);

    if (!document) {
      return jsonError('Document not found', 404);
    }

    const company = await CompanyModel.findById(session.companyId);
    if (company && document.openaiFileId) {
      await removeDocumentFromVectorStore({
        vectorStoreId: company.openaiVectorStoreId,
        openaiFileId: document.openaiFileId,
      });
    }

    await document.deleteOne();

    return jsonSuccess({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Delete document error:', error);
    return jsonError('Unable to delete document', 500);
  }
}
