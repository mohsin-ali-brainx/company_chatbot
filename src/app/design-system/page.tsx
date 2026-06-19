'use client';

import { useState } from 'react';
import { AppShell } from '@/components/layout';
import {
  Button,
  Card,
  CardHeader,
  Input,
  Modal,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Toast,
} from '@/components/ui';
import { useGetHealthQuery } from '@/store/api';

export default function DesignSystemPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const { data: health, isLoading, isError } = useGetHealthQuery();

  return (
    <AppShell title="Design System">
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Phase 0 Foundation"
            description="Design tokens, UI primitives, RTK Query, and custom server health check."
          />
          {isLoading ? <p className="text-sm text-gray-500">Checking API health...</p> : null}
          {isError ? <Toast message="Health check failed" variant="error" /> : null}
          {health ? (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-md border border-border bg-surface-muted p-4">
                <p className="text-xs uppercase text-gray-500">API</p>
                <p className="mt-1 font-medium text-navy">{health.status}</p>
              </div>
              <div className="rounded-md border border-border bg-surface-muted p-4">
                <p className="text-xs uppercase text-gray-500">Database</p>
                <p className="mt-1 font-medium text-navy">{health.services.database}</p>
              </div>
              <div className="rounded-md border border-border bg-surface-muted p-4">
                <p className="text-xs uppercase text-gray-500">Vector Backend</p>
                <p className="mt-1 font-medium text-navy">{health.services.vectorBackend}</p>
              </div>
            </div>
          ) : null}
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Buttons" />
            <div className="flex flex-wrap gap-3">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button isLoading>Loading</Button>
            </div>
          </Card>

          <Card>
            <CardHeader title="Inputs" />
            <div className="space-y-4">
              <Input label="Email" placeholder="you@company.com" />
              <Input label="Password" type="password" error="Password is required" />
            </div>
          </Card>

          <Card>
            <CardHeader title="Status Pills" />
            <div className="flex flex-wrap gap-2">
              <StatusPill label="Ready" variant="success" />
              <StatusPill label="Processing" variant="warning" />
              <StatusPill label="Failed" variant="danger" />
              <StatusPill label="Pending" variant="pending" />
            </div>
          </Card>

          <Card>
            <CardHeader title="Toasts" />
            <div className="space-y-3">
              <Toast message="Document uploaded successfully" variant="success" />
              <Toast message="Upload failed. Try again." variant="error" />
              <Toast message="Chunking settings saved" variant="info" />
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader
            title="Table"
            action={
              <Button size="sm" onClick={() => setModalOpen(true)}>
                Open Modal
              </Button>
            }
          />
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Type</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell>company-handbook.pdf</TableCell>
                <TableCell>PDF</TableCell>
                <TableCell>
                  <StatusPill label="Ready" variant="success" />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>pricing.docx</TableCell>
                <TableCell>DOCX</TableCell>
                <TableCell>
                  <StatusPill label="Processing" variant="warning" />
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm upload"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setModalOpen(false)}>Confirm</Button>
          </>
        }
      >
        <p className="text-sm text-gray-600">
          This modal pattern will be reused for uploads, deletes, and configuration changes.
        </p>
      </Modal>
    </AppShell>
  );
}
