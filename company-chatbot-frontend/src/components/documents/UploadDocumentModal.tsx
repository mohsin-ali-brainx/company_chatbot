'use client';

import { useRef, useState } from 'react';
import { Button, Modal } from '@/components/ui';
import { MAX_DOCUMENT_SIZE_BYTES, validateDocumentFile } from '@/lib/documents/validation';
import { getApiErrorMessage } from '@/lib/get-api-error';
import { formatFileSize } from '@/lib/utils';
import { useUploadDocumentMutation } from '@/store/api';

export function UploadDocumentModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [uploadDocument, { isLoading }] = useUploadDocumentMutation();

  function resetState() {
    setSelectedFile(null);
    setError('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  function handleClose() {
    if (isLoading) return;
    resetState();
    onClose();
  }

  function handleFileSelection(file: File | null) {
    if (!file) return;
    const validationError = validateDocumentFile(file);
    if (validationError) {
      setError(validationError);
      setSelectedFile(null);
      return;
    }
    setError('');
    setSelectedFile(file);
  }

  async function handleUpload() {
    if (!selectedFile) {
      setError('Choose a PDF, DOC, or DOCX file to upload');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      await uploadDocument(formData).unwrap();
      resetState();
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to upload document'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Upload document"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={handleUpload} isLoading={isLoading} disabled={!selectedFile}>
            Upload
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div
          className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-surface-muted px-6 py-10 text-center"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            handleFileSelection(event.dataTransfer.files?.[0] ?? null);
          }}
        >
          <p className="text-sm font-medium text-navy">Drag and drop your file here</p>
          <p className="mt-1 text-xs text-gray-500">PDF, DOC, or DOCX up to {formatFileSize(MAX_DOCUMENT_SIZE_BYTES)}</p>
          <Button type="button" variant="secondary" size="sm" className="mt-4">
            Choose file
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(event) => handleFileSelection(event.target.files?.[0] ?? null)}
          />
        </div>

        {selectedFile ? (
          <div className="rounded-md border border-border bg-white p-3 text-sm">
            <p className="font-medium text-navy">{selectedFile.name}</p>
            <p className="text-gray-500">{formatFileSize(selectedFile.size)}</p>
          </div>
        ) : null}

        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </div>
    </Modal>
  );
}
