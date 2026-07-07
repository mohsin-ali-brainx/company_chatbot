import { useEffect, useRef } from 'react';
import { useRealtimeCall } from '@/hooks/useRealtimeCall';

const END_REASON_LABEL: Record<string, string> = {
  'max-duration': 'Call ended — maximum call length reached.',
  error: 'Call ended due to an error.',
  'visitor-ended': 'Call ended.',
};

export function CallView({
  embedKey,
  visitorId,
  primaryColor,
  assistantBubbleStyle,
  radiusClassName,
  fontSizePx,
  smallFontSizePx,
}: {
  embedKey: string;
  visitorId: string;
  primaryColor: string;
  assistantBubbleStyle: React.CSSProperties;
  radiusClassName: string;
  fontSizePx: number;
  smallFontSizePx: number;
}) {
  const { state, endReason, transcript, error, muted, start, cleanup, toggleMute } = useRealtimeCall({
    embedKey,
    visitorId,
  });
  const scrollRef = useRef<HTMLDivElement>(null);

  // Tear down any live connection when leaving call mode or unmounting the
  // widget — via `cleanup`, not `end`, so we don't setState on unmount.
  useEffect(() => cleanup, [cleanup]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'auto' });
  }, [transcript]);

  const active = state === 'connecting' || state === 'active';

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-4 py-6 text-center">
      {transcript.length > 0 ? (
        <div ref={scrollRef} className="flex w-full flex-1 flex-col gap-2 overflow-y-auto text-left">
          {transcript.map((entry) => (
            <div key={entry.id} className={entry.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={`max-w-[85%] whitespace-pre-wrap ${radiusClassName} px-3.5 py-2.5 leading-relaxed`}
                style={{
                  fontSize: fontSizePx,
                  ...(entry.role === 'user'
                    ? { backgroundColor: primaryColor, color: '#ffffff' }
                    : assistantBubbleStyle),
                }}
              >
                {entry.content}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full"
            style={{ backgroundColor: active ? primaryColor : `${primaryColor}33` }}
          >
            <PhoneIcon color={active ? '#ffffff' : primaryColor} />
          </div>
          <p style={{ fontSize: fontSizePx }}>
            {state === 'idle' && 'Start a voice call with the assistant.'}
            {state === 'requesting-session' && 'Connecting…'}
            {state === 'connecting' && 'Connecting…'}
            {state === 'active' && 'Listening…'}
            {state === 'ended' && (endReason ? END_REASON_LABEL[endReason] : 'Call ended.')}
            {state === 'error' && (error || 'Something went wrong.')}
          </p>
        </div>
      )}

      <div className="flex w-full items-center justify-center gap-3">
        {active ? (
          <>
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-full border px-4 py-2 font-medium"
              style={{ fontSize: smallFontSizePx, borderColor: primaryColor, color: primaryColor }}
            >
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              onClick={cleanup}
              className="rounded-full px-5 py-2 font-medium text-white"
              style={{ fontSize: smallFontSizePx, backgroundColor: '#dc2626' }}
            >
              End call
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            disabled={state === 'requesting-session'}
            className="rounded-full px-6 py-2.5 font-medium text-white disabled:opacity-60"
            style={{ fontSize: fontSizePx, backgroundColor: primaryColor }}
          >
            {state === 'ended' || state === 'error' ? 'Call again' : 'Start call'}
          </button>
        )}
      </div>

      {error && active ? (
        <p className="text-red-600" style={{ fontSize: smallFontSizePx }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function PhoneIcon({ color }: { color: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2">
      <path
        d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
