import { cn } from '@/lib/utils';

type StatusVariant = 'success' | 'danger' | 'warning' | 'pending';

const variantClasses: Record<StatusVariant, string> = {
  success: 'bg-success-light text-success',
  danger: 'bg-danger-light text-danger',
  warning: 'bg-warning-light text-warning',
  pending: 'bg-gray-100 text-gray-600',
};

export function StatusPill({
  label,
  variant = 'pending',
}: {
  label: string;
  variant?: StatusVariant;
}) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-1 text-xs font-medium',
        variantClasses[variant]
      )}
    >
      {label}
    </span>
  );
}
