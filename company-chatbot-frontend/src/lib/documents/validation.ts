// Client-side file validation (browser File), ported from the original app.
export const MAX_DOCUMENT_SIZE_BYTES = 20 * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx']);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export function getFileExtension(filename: string): string {
  const index = filename.lastIndexOf('.');
  if (index === -1) return '';
  return filename.slice(index).toLowerCase();
}

export function validateDocumentFile(file: File): string | null {
  if (file.size === 0) {
    return 'File is empty';
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return 'File must be 20MB or smaller';
  }
  const extension = getFileExtension(file.name);
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return 'Only PDF, DOC, and DOCX files are allowed';
  }
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
    return 'Invalid file type. Only PDF, DOC, and DOCX files are allowed';
  }
  return null;
}

export function getDocumentTypeLabel(filename: string): string {
  const extension = getFileExtension(filename);
  if (extension === '.pdf') return 'PDF';
  if (extension === '.docx') return 'DOCX';
  if (extension === '.doc') return 'DOC';
  return 'FILE';
}