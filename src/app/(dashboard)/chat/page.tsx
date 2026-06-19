import { AppShell } from '@/components/layout';
import { ChatWorkspace } from '@/components/chat';

export default function ChatPage() {
  return (
    <AppShell title="Chat" flush>
      <ChatWorkspace />
    </AppShell>
  );
}
