'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/chat', label: 'Chat', icon: '💬' },
  { href: '/documents', label: 'Documents', icon: '📄' },
  { href: '/analytics', label: 'Analytics', icon: '📊' },
  { href: '/settings', label: 'Settings', icon: '⚙️' },
  { href: '/design-system', label: 'Design System', icon: '🎨' },
];

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-border bg-white transition-all duration-200',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      <div className="flex h-16 items-center border-b border-border px-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">
          CC
        </div>
        {!collapsed ? (
          <div className="ml-3">
            <p className="text-sm font-semibold text-navy">Company Chatbot</p>
            <p className="text-xs text-gray-500">Owner workspace</p>
          </div>
        ) : null}
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'bg-brand-light text-brand'
                  : 'text-gray-600 hover:bg-surface-muted hover:text-navy'
              )}
            >
              <span className="text-base">{item.icon}</span>
              {!collapsed ? <span className="ml-3">{item.label}</span> : null}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
