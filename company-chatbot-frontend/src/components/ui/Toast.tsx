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
  return (
    <div
      className={cn(
        'rounded-md border px-4 py-3 text-sm shadow-card',
        variantClasses[variant],
        className
      )}
      role="status"
    >
      {message}
    </div>
  );
}
