import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui';
import { useGetMeQuery, useLogoutMutation } from '@/store/api';

export function Topbar({
  title,
  onToggleSidebar,
}: {
  title: string;
  onToggleSidebar: () => void;
}) {
  const navigate = useNavigate();
  const { data } = useGetMeQuery();
  const [logout, { isLoading }] = useLogoutMutation();

  const userInitial = data?.user.email?.charAt(0).toUpperCase() ?? 'U';
  const companyName = data?.company.name ?? 'Workspace';

  async function handleLogout() {
    // Token is cleared client-side regardless of server response; a rejected
    // logout call must not skip navigate(), or the user is stranded on a
    // tokenless but still-rendered page.
    try {
      await logout().unwrap();
    } finally {
      navigate('/login');
    }
  }

  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-white px-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onToggleSidebar} aria-label="Toggle sidebar">
          ☰
        </Button>
        <div>
          <h1 className="text-lg font-semibold text-navy">{title}</h1>
          <p className="text-xs text-gray-500">{companyName}</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={handleLogout} isLoading={isLoading}>
          Log out
        </Button>
        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white"
          aria-label="User menu"
        >
          {userInitial}
        </button>
      </div>
    </header>
  );
}
