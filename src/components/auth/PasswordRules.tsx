import { cn } from '@/lib/utils';

const rules = [
  { id: 'length', label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { id: 'uppercase', label: 'One uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { id: 'number', label: 'One number', test: (value: string) => /[0-9]/.test(value) },
];

export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="space-y-2">
      {rules.map((rule) => {
        const passed = rule.test(password);
        return (
          <li key={rule.id} className="flex items-center gap-2 text-sm">
            <span
              className={cn(
                'flex h-4 w-4 items-center justify-center rounded-full text-[10px]',
                passed ? 'bg-success text-white' : 'bg-gray-200 text-gray-500'
              )}
            >
              {passed ? '✓' : '•'}
            </span>
            <span className={passed ? 'text-success' : 'text-gray-500'}>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
