import { cn } from '@/lib/utils';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ className, label, error, id, ...props }: TextareaProps) {
  const textareaId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={textareaId} className="text-sm font-medium text-navy">
          {label}
        </label>
      ) : null}
      <textarea
        id={textareaId}
        className={cn(
          'min-h-32 w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-navy outline-none transition-colors placeholder:text-gray-400 focus:border-brand',
          error && 'border-danger focus:border-danger',
          className
        )}
        {...props}
      />
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
