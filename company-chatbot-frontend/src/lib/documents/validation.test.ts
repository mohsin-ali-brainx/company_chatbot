import { describe, expect, it } from 'vitest';
import { getDocumentTypeLabel, getFileExtension, MAX_DOCUMENT_SIZE_BYTES, validateDocumentFile } from './validation';

function makeFile({
  name = 'file.pdf',
  size = 1024,
  type = 'application/pdf',
}: { name?: string; size?: number; type?: string } = {}): File {
  const file = new File([new Uint8Array(size)], name, { type });
  return file;
}

describe('validateDocumentFile', () => {
  it('accepts a valid PDF', () => {
    expect(validateDocumentFile(makeFile())).toBeNull();
  });

  it('rejects an empty file', () => {
    expect(validateDocumentFile(makeFile({ size: 0 }))).toMatch(/empty/i);
  });

  it('rejects a file larger than the 20MB limit', () => {
    expect(validateDocumentFile(makeFile({ size: MAX_DOCUMENT_SIZE_BYTES + 1 }))).toMatch(/20MB/);
  });

  it('rejects a disallowed extension', () => {
    expect(validateDocumentFile(makeFile({ name: 'file.txt', type: 'text/plain' }))).toMatch(
      /PDF, DOC, and DOCX/
    );
  });

  it('rejects a mismatched mime type for an allowed extension', () => {
    expect(validateDocumentFile(makeFile({ name: 'file.pdf', type: 'text/plain' }))).toMatch(
      /Invalid file type/
    );
  });
});

describe('getFileExtension', () => {
  it('returns the lowercased extension including the dot', () => {
    expect(getFileExtension('Report.PDF')).toBe('.pdf');
  });

  it('returns an empty string when there is no extension', () => {
    expect(getFileExtension('README')).toBe('');
  });
});

describe('getDocumentTypeLabel', () => {
  it.each([
    ['report.pdf', 'PDF'],
    ['report.docx', 'DOCX'],
    ['report.doc', 'DOC'],
    ['report.xyz', 'FILE'],
  ])('labels %s as %s', (filename, label) => {
    expect(getDocumentTypeLabel(filename)).toBe(label);
  });
});