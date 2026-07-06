import { Navigate, Outlet } from 'react-router-dom';
import { getAuthToken, clearAuthToken, isTokenExpired } from '@/lib/auth/token';
import { useGetMeQuery } from '@/store/api';

// Client-side replacement for the Next middleware. The token is readable
// (localStorage), so gate on its presence, then confirm with GET /auth/me —
// a 401 means a stale token, so clear it and bounce to /login.
export function RequireAuth() {
  const token = getAuthToken();
  // Pre-empt an expired token: decode `exp` before firing /auth/me so an
  // obviously-stale token bounces straight to /login instead of round-tripping.
  const tokenExpired = isTokenExpired(token);
  const { isError, error, isLoading, refetch } = useGetMeQuery(undefined, {
    skip: !token || tokenExpired,
  });

  if (!token || tokenExpired) {
    if (tokenExpired) clearAuthToken();
    return <Navigate to="/login" replace />;
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-gray-500">
        Loading…
      </div>
    );
  }

  if (isError) {
    const status = (error as { status?: number } | undefined)?.status;
    if (status === 401) {
      clearAuthToken();
      return <Navigate to="/login" replace />;
    }

    // Network error / 5xx: don't fall through to rendering protected content
    // on an unverified session — show a retry state instead.
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-sm text-gray-500">
        <p>Unable to verify your session. Check your connection and try again.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="rounded-md border border-border px-4 py-2 text-sm font-medium text-navy hover:bg-surface-muted"
        >
          Retry
        </button>
      </div>
    );
  }

  return <Outlet />;
}

// Keeps authenticated users out of the auth pages.
export function RedirectIfAuthed() {
  const token = getAuthToken();
  // Avoid the /login -> /chat -> 401 -> /login hop for an obviously-expired
  // token by checking `exp` here too.
  if (token && !isTokenExpired(token)) {
    return <Navigate to="/chat" replace />;
  }
  return <Outlet />;
}