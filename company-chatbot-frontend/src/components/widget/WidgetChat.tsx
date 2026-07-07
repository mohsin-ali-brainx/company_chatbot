// Preset fonts are bundled via @fontsource (replaces next/font/google) — self-hosted,
// no customer-supplied font URLs. Each family's CSS is only imported when a tenant
// actually selects it, so embeds that stick with 'system'/'georgia' don't ship
// ~1.9MB of unused Inter/Roboto weight files.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_CHAT_MESSAGE_LENGTH } from '@/lib/constants';
import { consumeSseStream } from '@/lib/sse';
import type { ChatStreamEvent } from '@/types';
import { CallView } from './CallView';

type WidgetMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

type WidgetTheme = 'light' | 'dark';
type WidgetFontFamily = 'system' | 'inter' | 'roboto' | 'georgia';
type WidgetFontSize = 'sm' | 'md' | 'lg';
type WidgetBorderRadius = 'rounded' | 'square';

function loadFontFamily(fontFamily: WidgetFontFamily): void {
  if (fontFamily === 'inter') {
    void import('@fontsource/inter/400.css');
    void import('@fontsource/inter/500.css');
    void import('@fontsource/inter/600.css');
  } else if (fontFamily === 'roboto') {
    void import('@fontsource/roboto/400.css');
    void import('@fontsource/roboto/500.css');
    void import('@fontsource/roboto/700.css');
  }
}

function fontFamilyInlineStyle(fontFamily: WidgetFontFamily): React.CSSProperties {
  if (fontFamily === 'inter') return { fontFamily: 'Inter, system-ui, sans-serif' };
  if (fontFamily === 'roboto') return { fontFamily: 'Roboto, system-ui, sans-serif' };
  if (fontFamily === 'georgia') return { fontFamily: 'Georgia, "Times New Roman", serif' };
  return {};
}

const FONT_SIZE_PX: Record<WidgetFontSize, { base: number; small: number }> = {
  sm: { base: 13, small: 11 },
  md: { base: 14, small: 12 },
  lg: { base: 16, small: 13 },
};

const RADIUS_CLASSES: Record<WidgetBorderRadius, { bubble: string; field: string }> = {
  rounded: { bubble: 'rounded-2xl', field: 'rounded-xl' },
  square: { bubble: 'rounded-none', field: 'rounded-none' },
};

const VISITOR_STORAGE_KEY = 'cw_visitor_id';

function threadStorageKey(embedKey: string): string {
  return `cw_thread_${embedKey}`;
}

function readStoredVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `v_${Date.now()}_${Math.round(Math.random() * 1e9)}`;
    window.localStorage.setItem(VISITOR_STORAGE_KEY, created);
    return created;
  } catch {
    return `v_${Date.now()}`;
  }
}

function themeTokens(theme: WidgetTheme) {
  const dark = theme === 'dark';
  return {
    surface: dark ? '#0f172a' : '#f9fafb',
    composer: dark ? '#0f172a' : '#ffffff',
    composerBorder: dark ? '#1e293b' : '#e5e7eb',
    inputBg: dark ? '#1e293b' : '#ffffff',
    inputBorder: dark ? '#334155' : '#d1d5db',
    inputText: dark ? '#f1f5f9' : '#111827',
    assistantBubble: dark
      ? { backgroundColor: '#1e293b', color: '#f1f5f9', border: '1px solid #334155' }
      : { backgroundColor: '#ffffff', color: '#1e293b', border: '1px solid #e5e7eb' },
  };
}

export function WidgetChat({
  embedKey,
  botName,
  welcomeMessage,
  primaryColor,
  theme = 'light',
  avatarUrl = '',
  fontFamily = 'system',
  fontSize = 'md',
  borderRadius = 'rounded',
  hideHeader = false,
  previewMode = false,
  voiceEnabled = false,
}: {
  embedKey: string;
  botName: string;
  welcomeMessage: string;
  primaryColor: string;
  theme?: WidgetTheme;
  avatarUrl?: string;
  fontFamily?: WidgetFontFamily;
  fontSize?: WidgetFontSize;
  borderRadius?: WidgetBorderRadius;
  hideHeader?: boolean;
  previewMode?: boolean;
  // Wired up to the call UI in a later phase; accepted now so config plumbing
  // (Settings -> embed config -> boot config -> here) can land independently.
  voiceEnabled?: boolean;
}) {
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'chat' | 'call'>('chat');

  const visitorIdRef = useRef<string>('');
  const threadIdRef = useRef<string | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const idCounter = useRef(0);

  const tokens = useMemo(() => themeTokens(theme), [theme]);
  const sizes = FONT_SIZE_PX[fontSize];
  const radius = RADIUS_CLASSES[borderRadius];

  // Only fetch the font CSS for the family actually in use.
  useEffect(() => {
    loadFontFamily(fontFamily);
  }, [fontFamily]);

  // Preview mode (Settings page): seed a sample exchange, no network / storage.
  useEffect(() => {
    if (!previewMode) return;
    setMessages([
      { id: 'preview-user', role: 'user', content: 'Do you offer support?' },
      {
        id: 'preview-assistant',
        role: 'assistant',
        content: 'Yes — our team is here to help. Ask me anything!',
      },
    ]);
  }, [previewMode]);

  // Live mode: restore visitor id + prior conversation for this embed key.
  useEffect(() => {
    if (previewMode) return;
    const visitorId = readStoredVisitorId();
    visitorIdRef.current = visitorId;

    let threadId: string | undefined;
    try {
      threadId = window.localStorage.getItem(threadStorageKey(embedKey)) ?? undefined;
    } catch {
      threadId = undefined;
    }
    threadIdRef.current = threadId;
    if (!threadId) return;

    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams({ embedKey, threadId, visitorId });
        const response = await fetch(`/api/public/chat?${params.toString()}`);
        if (!response.ok) return;
        const data = (await response.json()) as {
          messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
        };
        if (cancelled || !Array.isArray(data.messages)) return;
        setMessages(
          data.messages.map((message, index) => ({
            id: `history-${index}`,
            role: message.role,
            content: message.content,
          }))
        );
      } catch {
        /* history is best-effort — a failure just starts the visitor fresh */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [embedKey, previewMode]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: isStreaming ? 'auto' : 'smooth',
    });
  }, [messages, streaming, isStreaming]);

  const nextId = useCallback(() => {
    idCounter.current += 1;
    return `m_${idCounter.current}`;
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const message = raw.trim();
      if (previewMode || !message || isStreaming || message.length > MAX_CHAT_MESSAGE_LENGTH) return;

      setError('');
      setMessages((current) => [...current, { id: nextId(), role: 'user', content: message }]);
      setInput('');
      setIsStreaming(true);
      setStreaming('');

      let assistantText = '';
      try {
        const response = await fetch('/api/public/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({
            embedKey,
            visitorId: visitorIdRef.current,
            threadId: threadIdRef.current,
            message,
          }),
        });

        const returnedThreadId = response.headers.get('X-Thread-Id');
        if (returnedThreadId) {
          threadIdRef.current = returnedThreadId;
          try {
            window.localStorage.setItem(threadStorageKey(embedKey), returnedThreadId);
          } catch {
            /* storage unavailable — conversation just won't persist across reloads */
          }
        }

        if (!response.ok || !response.body) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? 'Unable to send message');
        }

        await consumeSseStream<ChatStreamEvent>(response.body, (event) => {
          if (event.type === 'token') {
            assistantText += event.content;
            setStreaming(assistantText);
          }
          if (event.type === 'error') {
            throw new Error(event.message);
          }
        });

        setMessages((current) => [
          ...current,
          { id: nextId(), role: 'assistant', content: assistantText },
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      } finally {
        setStreaming('');
        setIsStreaming(false);
      }
    },
    [embedKey, isStreaming, nextId, previewMode]
  );

  const initial = botName.charAt(0).toUpperCase() || 'A';
  const canCall =
    voiceEnabled &&
    !previewMode &&
    typeof window !== 'undefined' &&
    typeof window.RTCPeerConnection !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia;

  return (
    <div
      className="flex h-full flex-col"
      style={{ backgroundColor: tokens.surface, ...fontFamilyInlineStyle(fontFamily) }}
    >
      {/* Header */}
      {!hideHeader ? (
        <header
          className="flex items-center justify-between gap-3 px-4 py-3 text-white"
          style={{ backgroundColor: primaryColor }}
        >
          <div className="flex min-w-0 items-center gap-3">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={botName}
                className="h-8 w-8 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 font-semibold">
                {initial}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold leading-tight" style={{ fontSize: sizes.base }}>
                {botName}
              </p>
              <p className="text-white/80 leading-tight" style={{ fontSize: sizes.small }}>
                Online
              </p>
            </div>
          </div>
          {canCall ? (
            <button
              type="button"
              onClick={() => setMode((current) => (current === 'chat' ? 'call' : 'chat'))}
              aria-label={mode === 'chat' ? 'Start a voice call' : 'Back to chat'}
              aria-pressed={mode === 'call'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 hover:bg-white/30"
            >
              {mode === 'chat' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
                  <path
                    d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <span className="text-base leading-none">✕</span>
              )}
            </button>
          ) : null}
        </header>
      ) : null}

      {mode === 'call' ? (
        <CallView
          embedKey={embedKey}
          visitorId={visitorIdRef.current}
          primaryColor={primaryColor}
          assistantBubbleStyle={tokens.assistantBubble}
          radiusClassName={radius.bubble}
          fontSizePx={sizes.base}
          smallFontSizePx={sizes.small}
        />
      ) : (
        <>
      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-4">
        <div className="flex flex-col gap-3">
          <Bubble
            role="assistant"
            primaryColor={primaryColor}
            assistantStyle={tokens.assistantBubble}
            radiusClassName={radius.bubble}
            fontSizePx={sizes.base}
          >
            {welcomeMessage}
          </Bubble>

          {messages.map((message) => (
            <Bubble
              key={message.id}
              role={message.role}
              primaryColor={primaryColor}
              assistantStyle={tokens.assistantBubble}
              radiusClassName={radius.bubble}
              fontSizePx={sizes.base}
            >
              {message.content}
            </Bubble>
          ))}

          {streaming ? (
            <Bubble
              role="assistant"
              primaryColor={primaryColor}
              assistantStyle={tokens.assistantBubble}
              radiusClassName={radius.bubble}
              fontSizePx={sizes.base}
            >
              {streaming}
              <span className="ml-0.5 animate-pulse">▍</span>
            </Bubble>
          ) : null}

          {isStreaming && !streaming ? (
            <Bubble
              role="assistant"
              primaryColor={primaryColor}
              assistantStyle={tokens.assistantBubble}
              radiusClassName={radius.bubble}
              fontSizePx={sizes.base}
            >
              <span className="animate-pulse">…</span>
            </Bubble>
          ) : null}

          {error ? (
            <p
              className="rounded-lg bg-red-50 px-3 py-2 text-center text-red-600"
              style={{ fontSize: sizes.small }}
            >
              {error}
            </p>
          ) : null}
        </div>
      </div>

      {/* Composer — a plain div, not a <form>: this component can be embedded inside a
          host page's own <form> (e.g. the Settings live preview), and nested <form>
          elements are invalid HTML that breaks hydration. */}
      <div
        className="border-t p-3"
        style={{ backgroundColor: tokens.composer, borderColor: tokens.composerBorder }}
      >
        <div className="flex items-end gap-2">
          <textarea
            aria-label="Message"
            value={input}
            onChange={(event) => setInput(event.target.value.slice(0, MAX_CHAT_MESSAGE_LENGTH))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send(input);
              }
            }}
            rows={1}
            placeholder="Type your message…"
            disabled={isStreaming || previewMode}
            className={`max-h-28 min-h-[42px] flex-1 resize-none ${radius.field} px-3 py-2.5 outline-none disabled:opacity-60`}
            style={{
              backgroundColor: tokens.inputBg,
              border: `1px solid ${tokens.inputBorder}`,
              color: tokens.inputText,
              fontSize: sizes.base,
            }}
          />
          <button
            type="button"
            onClick={() => void send(input)}
            disabled={isStreaming || previewMode || !input.trim()}
            className={`h-[42px] shrink-0 ${radius.field} px-4 font-medium text-white transition-opacity disabled:opacity-40`}
            style={{ backgroundColor: primaryColor, fontSize: sizes.base }}
          >
            Send
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

function Bubble({
  role,
  primaryColor,
  assistantStyle,
  radiusClassName,
  fontSizePx,
  children,
}: {
  role: 'user' | 'assistant';
  primaryColor: string;
  assistantStyle: React.CSSProperties;
  radiusClassName: string;
  fontSizePx: number;
  children: React.ReactNode;
}) {
  const isUser = role === 'user';
  return (
    <div className={isUser ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap ${radiusClassName} px-3.5 py-2.5 leading-relaxed`}
        style={{
          fontSize: fontSizePx,
          ...(isUser ? { backgroundColor: primaryColor, color: '#ffffff' } : assistantStyle),
        }}
      >
        {children}
      </div>
    </div>
  );
}
