// Ported from src/lib/documents/validation.ts. Adapted to validate a multer file
// descriptor ({ originalname, size, mimetype }) instead of a Web File.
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

export function validateDocumentFile(file: {
  originalname: string;
  size: number;
  mimetype: string;
}): string | null {
  if (file.size === 0) {
    return 'File is empty';
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return 'File must be 20MB or smaller';
  }
  const extension = getFileExtension(file.originalname);
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return 'Only PDF, DOC, and DOCX files are allowed';
  }
  if (file.mimetype && !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return 'Invalid file type. Only PDF, DOC, and DOCX files are allowed';
  }
  return null;
}