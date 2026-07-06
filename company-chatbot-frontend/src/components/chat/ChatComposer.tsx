import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui';
import { MAX_CHAT_MESSAGE_LENGTH } from '@/lib/constants';
import { cn } from '@/lib/utils';

export function ChatComposer({
  disabled,
  isStreaming,
  onSend,
  onStop,
  onTyping,
}: {
  disabled?: boolean;
  isStreaming: boolean;
  onSend: (message: string) => void;
  onStop: () => void;
  onTyping?: () => void;
}) {
  const [message, setMessage] = useState('');

  const trimmedLength = message.trim().length;
  const isOverLimit = message.length > MAX_CHAT_MESSAGE_LENGTH;
  const showCounter = message.length > MAX_CHAT_MESSAGE_LENGTH * 0.8;

  const counterClass = useMemo(() => {
    if (isOverLimit) return 'text-danger';
    if (message.length > MAX_CHAT_MESSAGE_LENGTH * 0.95) return 'text-warning';
    return 'text-gray-400';
  }, [isOverLimit, message.length]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || disabled || isStreaming || isOverLimit) return;
    onSend(trimmed);
    setMessage('');
  }

  return (
    <form onSubmit={handleSubmit} className="border-t border-border bg-white px-4 py-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <div className="flex items-end gap-3">
          <textarea
            value={message}
            onChange={(event) => {
              const next = event.target.value.slice(0, MAX_CHAT_MESSAGE_LENGTH + 1);
              setMessage(next);
              if (next.trim()) {
                onTyping?.();
              }
            }}
            placeholder="Ask about your company documents..."
            rows={1}
            maxLength={MAX_CHAT_MESSAGE_LENGTH + 1}
            disabled={disabled || isStreaming}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            className={cn(
              'max-h-40 min-h-11 flex-1 resize-none rounded-xl border bg-surface-muted px-4 py-3 text-sm text-navy outline-none focus:border-brand',
              isOverLimit ? 'border-danger' : 'border-border',
              (disabled || isStreaming) && 'opacity-60'
            )}
          />
          {isStreaming ? (
            <Button type="button" variant="secondary" onClick={onStop}>
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={disabled || !trimmedLength || isOverLimit}
            >
              Send
            </Button>
          )}
        </div>
        {showCounter ? (
          <p className={cn('text-right text-xs', counterClass)}>
            {message.length.toLocaleString()} / {MAX_CHAT_MESSAGE_LENGTH.toLocaleString()}
          </p>
        ) : null}
      </div>
    </form>
  );
}
