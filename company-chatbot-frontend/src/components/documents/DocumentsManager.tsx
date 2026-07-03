'use client';

import { useEffect, useMemo, useState } from 'react';
import { UploadDocumentModal } from '@/components/documents/UploadDocumentModal';
import {
  Button,
  Card,
  CardHeader,
  Modal,
  Skeleton,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Toast,
} from '@/components/ui';
import { getDocumentTypeLabel } from '@/lib/documents/validation';
import { getApiErrorMessage } from '@/lib/get-api-error';
import { formatFileSize } from '@/lib/utils';
import type { DocumentStatus, KnowledgeDocument } from '@/types';
import { useDeleteDocumentMutation, useGetDocumentsQuery } from '@/store/api';

function getStatusVariant(status: DocumentStatus): 'success' | 'warning' | 'danger' {
  if (status === 'ready') return 'success';
  if (status === 'failed') return 'danger';
  return 'warning';
}

function getStatusLabel(status: DocumentStatus): string {
  if (status === 'ready') return 'Ready';
  if (status === 'failed') return 'Failed';
  return 'Processing';
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function DocumentsManager() {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeDocument | null>(null);
  const { data, isLoading, isError, isFetching, refetch } = useGetDocumentsQuery();
  const [deleteDocument, { isLoading: isDeleting }] = useDeleteDocumentMutation();
  const [deleteError, setDeleteError] = useState('');

  const documents = useMemo(() => data?.documents ?? [], [data?.documents]);
  const hasPending = useMemo(
    () => documents.some((document) => document.status === 'pending'),
    [documents]
  );

  useEffect(() => {
    if (!hasPending) return;
    const interval = setInterval(() => {
      refetch();
    }, 3000);
    return () => clearInterval(interval);
  }, [hasPending, refetch]);

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleteError('');

    try {
      await deleteDocument(deleteTarget.id).unwrap();
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(getApiErrorMessage(error, 'Unable to delete document'));
    }
  }

  return (
    <>
      <Card>
        <CardHeader
          title="Knowledge documents"
          description="Upload PDF, DOC, or DOCX files to build your company knowledge base."
          action={
            <Button onClick={() => setUploadOpen(true)}>Upload document</Button>
          }
        />

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-dashed border-border bg-surface-muted p-10 text-center">
            <p className="text-sm font-medium text-navy">Unable to load documents</p>
            <Button className="mt-4" variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface-muted p-10 text-center">
            <p className="text-sm font-medium text-navy">No documents yet</p>
            <p className="mt-1 text-sm text-gray-500">
              Upload your first PDF or Word document to start training the chatbot.
            </p>
            <Button className="mt-4" onClick={() => setUploadOpen(true)}>
              Upload document
            </Button>
          </div>
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Type</TableHeaderCell>
                <TableHeaderCell>Size</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Uploaded</TableHeaderCell>
                <TableHeaderCell>Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {documents.map((document) => (
                <TableRow key={document.id}>
                  <TableCell className="font-medium">{document.filename}</TableCell>
                  <TableCell>{getDocumentTypeLabel(document.filename)}</TableCell>
                  <TableCell>{formatFileSize(document.sizeBytes)}</TableCell>
                  <TableCell>
                    <StatusPill
                      label={getStatusLabel(document.status)}
                      variant={getStatusVariant(document.status)}
                    />
                  </TableCell>
                  <TableCell>{formatDate(document.createdAt)}</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(document)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {hasPending && isFetching ? (
          <p className="mt-4 text-xs text-gray-500">Refreshing processing status...</p>
        ) : null}
      </Card>

      <UploadDocumentModal open={uploadOpen} onClose={() => setUploadOpen(false)} />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
        title="Delete document"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDelete} isLoading={isDeleting}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-gray-600">
          Are you sure you want to delete{' '}
          <span className="font-medium text-navy">{deleteTarget?.filename}</span>? This removes it
          from your company knowledge base.
        </p>
        {deleteError ? (
          <div className="mt-4">
            <Toast message={deleteError} variant="error" />
          </div>
        ) : null}
      </Modal>
    </>
  );
}
