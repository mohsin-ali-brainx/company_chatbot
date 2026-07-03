import { Navigate, Outlet } from 'react-router-dom';
import { getAuthToken, clearAuthToken } from '@/lib/auth/token';
import { useGetMeQuery } from '@/store/api';

// Client-side replacement for the Next middleware. The token is readable
// (localStorage), so gate on its presence, then confirm with GET /auth/me —
// a 401 means a stale token, so clear it and bounce to /login.
export function RequireAuth() {
  const token = getAuthToken();
  const { isError, error, isLoading } = useGetMeQuery(undefined, { skip: !token });

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (isError) {
    const status = (error as { status?: number } | undefined)?.status;
    if (status === 401) {
      clearAuthToken();
      return <Navigate to="/login" replace />;
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-gray-500">
        Loading…
      </div>
    );
  }

  return <Outlet />;
}

// Keeps authenticated users out of the auth pages.
export function RedirectIfAuthed() {
  const token = getAuthToken();
  if (token) {
    return <Navigate to="/chat" replace />;
  }
  return <Outlet />;
}