import { StoreProvider } from '@/components/providers/StoreProvider';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return <StoreProvider>{children}</StoreProvider>;
}
