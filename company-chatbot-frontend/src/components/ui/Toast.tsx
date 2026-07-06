import { cn } from '@/lib/utils';

type ToastVariant = 'success' | 'error' | 'info';

const variantClasses: Record<ToastVariant, string> = {
  success: 'border-success/20 bg-success-light text-success',
  error: 'border-danger/20 bg-danger-light text-danger',
  info: 'border-brand/20 bg-brand-light text-brand',
};

export function Toast({
  message,
  variant = 'info',
  className,
}: {
  message: string;
  variant?: ToastVariant;
  className?: string;
}) {
  // Errors need assertive announcement (role="alert") so screen readers
  // interrupt for them; success/info remain polite ("status").
  const role = variant === 'error' ? 'alert' : 'status';

  return (
    <div
      className={cn(
        'rounded-md border px-4 py-3 text-sm shadow-card',
        variantClasses[variant],
        className
      )}
      role={role}
    >
      {message}
    </div>
  );
}
