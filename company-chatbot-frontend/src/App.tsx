import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth, RedirectIfAuthed } from '@/components/auth/AuthGuard';
import { LoginForm } from '@/components/auth/LoginForm';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { ChatWorkspace } from '@/components/chat/ChatWorkspace';
import { DocumentsManager } from '@/components/documents/DocumentsManager';
import { AnalyticsView } from '@/components/analytics/AnalyticsView';
import { SettingsForm } from '@/components/settings/SettingsForm';

export default function App() {
  return (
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
  );
}