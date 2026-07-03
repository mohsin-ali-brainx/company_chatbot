'use client';

import { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function AppShell({
  title,
  children,
  flush = false,
}: {
  title: string;
  children: React.ReactNode;
  flush?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex h-screen bg-surface-muted">
      <Sidebar collapsed={collapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={title} onToggleSidebar={() => setCollapsed((value) => !value)} />
        <main className={flush ? 'flex min-h-0 flex-1 flex-col' : 'flex-1 overflow-auto p-6'}>
          {children}
        </main>
      </div>
    </div>
  );
}
