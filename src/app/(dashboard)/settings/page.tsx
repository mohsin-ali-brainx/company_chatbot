import { AppShell } from '@/components/layout';
import { SettingsForm } from '@/components/settings';

export default function SettingsPage() {
  return (
    <AppShell title="Settings">
      <SettingsForm />
    </AppShell>
  );
}
