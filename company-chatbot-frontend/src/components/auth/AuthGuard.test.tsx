import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth, RedirectIfAuthed } from './AuthGuard';

const useGetMeQuery = vi.fn();

vi.mock('@/store/api', () => ({
  useGetMeQuery: (...args: unknown[]) => useGetMeQuery(...args),
}));

const TOKEN_KEY = 'cw_auth_token';

function renderGuarded() {
  return render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route path="/login" element={<div>Login page</div>} />
        <Route element={<RequireAuth />}>
          <Route path="/protected" element={<div>Protected content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('RequireAuth', () => {
  beforeEach(() => {
    localStorage.clear();
    useGetMeQuery.mockReset();
  });

  it('redirects to /login when there is no token', () => {
    useGetMeQuery.mockReturnValue({ isError: false, error: undefined, isLoading: false, refetch: vi.fn() });
    renderGuarded();
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('shows a loading state while /auth/me is in flight', () => {
    localStorage.setItem(TOKEN_KEY, 'token-123');
    useGetMeQuery.mockReturnValue({ isError: false, error: undefined, isLoading: true, refetch: vi.fn() });
    renderGuarded();
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it('renders protected content once authenticated', () => {
    localStorage.setItem(TOKEN_KEY, 'token-123');
    useGetMeQuery.mockReturnValue({ isError: false, error: undefined, isLoading: false, refetch: vi.fn() });
    renderGuarded();
    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  it('clears the token and redirects to /login on a 401', () => {
    localStorage.setItem(TOKEN_KEY, 'stale-token');
    useGetMeQuery.mockReturnValue({
      isError: true,
      error: { status: 401 },
      isLoading: false,
      refetch: vi.fn(),
    });
    renderGuarded();
    expect(screen.getByText('Login page')).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('shows a retry error state (not protected content) on a non-401 error', () => {
    localStorage.setItem(TOKEN_KEY, 'token-123');
    useGetMeQuery.mockReturnValue({
      isError: true,
      error: { status: 500 },
      isLoading: false,
      refetch: vi.fn(),
    });
    renderGuarded();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
    expect(screen.getByText(/unable to verify your session/i)).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('token-123');
  });
});

describe('RedirectIfAuthed', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('redirects authenticated users away from the login page', () => {
    localStorage.setItem(TOKEN_KEY, 'token-123');
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/chat" element={<div>Chat page</div>} />
          <Route element={<RedirectIfAuthed />}>
            <Route path="/login" element={<div>Login page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Chat page')).toBeInTheDocument();
  });

  it('renders the login page for unauthenticated visitors', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/chat" element={<div>Chat page</div>} />
          <Route element={<RedirectIfAuthed />}>
            <Route path="/login" element={<div>Login page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });
});
