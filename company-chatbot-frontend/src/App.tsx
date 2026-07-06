import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth, RedirectIfAuthed } from '@/components/auth/AuthGuard';

// Route-level code splitting: each route was previously statically imported,
// producing a single ~495KB chunk. Lazy-loading means the login bundle
// doesn't ship the chat/documents/analytics/settings code, and vice versa.
const LoginForm = lazy(() => import('@/components/auth/LoginForm').then((m) => ({ default: m.LoginForm })));
const RegisterForm = lazy(() =>
  import('@/components/auth/RegisterForm').then((m) => ({ default: m.RegisterForm }))
);
const ForgotPasswordForm = lazy(() =>
  import('@/components/auth/ForgotPasswordForm').then((m) => ({ default: m.ForgotPasswordForm }))
);
const ChatWorkspace = lazy(() =>
  import('@/components/chat/ChatWorkspace').then((m) => ({ default: m.ChatWorkspace }))
);
const DocumentsManager = lazy(() =>
  import('@/components/documents/DocumentsManager').then((m) => ({ default: m.DocumentsManager }))
);
const AnalyticsView = lazy(() =>
  import('@/components/analytics/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const SettingsForm = lazy(() =>
  import('@/components/settings/SettingsForm').then((m) => ({ default: m.SettingsForm }))
);

function RouteFallback() {
  return (
    <div className="flex h-screen items-center justify-center text-sm text-gray-500">
      Loading…
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<RedirectIfAuthed />}>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/forgot-password" element={<ForgotPasswordForm />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route
            path="/chat"
            element={
              <AppShell title="Chat" flush>
                <ChatWorkspace />
              </AppShell>
            }
          />
          <Route
            path="/documents"
            element={
              <AppShell title="Documents">
                <DocumentsManager />
              </AppShell>
            }
          />
          <Route
            path="/analytics"
            element={
              <AppShell title="Analytics">
                <AnalyticsView />
              </AppShell>
            }
          />
          <Route
            path="/settings"
            element={
              <AppShell title="Settings">
                <SettingsForm />
              </AppShell>
            }
          />
        </Route>

        <Route path="/" element={<Navigate to="/chat" replace />} />
        <Route path="*" element={<Navigate to="/chat" replace />} />
      </Routes>
    </Suspense>
  );
}
