import { AppShell } from '@/components/layout';
import { DocumentsManager } from '@/components/documents';

export default function DocumentsPage() {
  return (
    <AppShell title="Documents">
      <DocumentsManager />
    </AppShell>
  );
}
