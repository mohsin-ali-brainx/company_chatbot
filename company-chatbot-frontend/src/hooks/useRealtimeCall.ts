import { useCallback, useRef, useState } from 'react';
import {
  extractCompletedTurn,
  extractErrorMessage,
  extractFunctionCall,
  parseRealtimeMessage,
} from '@/lib/realtimeCall';

export type CallState = 'idle' | 'requesting-session' | 'connecting' | 'active' | 'ended' | 'error';
export type CallEndReason = 'visitor-ended' | 'max-duration' | 'error';
export type TranscriptEntry = { id: string; role: 'user' | 'assistant'; content: string };

// GA WebRTC endpoint (per OpenAI's realtime-webrtc guide) — no ?model= query
// param needed here; the model is already fixed by the session config baked
// into the ephemeral client secret when it was minted server-side.
const OPENAI_REALTIME_CALLS_URL = 'https://api.openai.com/v1/realtime/calls';

function callThreadStorageKey(embedKey: string): string {
  return `cw_call_thread_${embedKey}`;
}

interface SessionMintResponse {
  mock: boolean;
  clientSecret: string;
  expiresAt: number;
  threadId: string;
  model: string;
  voice: string;
  maxDurationSeconds: number;
}

function isRealtimeCallSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.RTCPeerConnection !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

export function useRealtimeCall({ embedKey, visitorId }: { embedKey: string; visitorId: string }) {
  const [state, setState] = useState<CallState>('idle');
  const [endReason, setEndReason] = useState<CallEndReason | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const threadIdRef = useRef<string | undefined>(undefined);
  const durationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnCounter = useRef(0);

  const cleanup = useCallback(() => {
    if (durationTimerRef.current) {
      clearTimeout(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    dcRef.current?.close();
    dcRef.current = null;
    pcRef.current?.getSenders().forEach((sender) => sender.track?.stop());
    pcRef.current?.close();
    pcRef.current = null;
    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current = null;
    if (audioElRef.current) {
      audioElRef.current.srcObject = null;
      audioElRef.current.remove();
      audioElRef.current = null;
    }
  }, []);

  // Best-effort logging call, one retry — must never block the live call.
  const postTranscript = useCallback(
    (role: 'user' | 'assistant', content: string, externalTurnId: string) => {
      const threadId = threadIdRef.current;
      if (!threadId || !content.trim()) return;
      const body = JSON.stringify({ embedKey, visitorId, threadId, role, content, externalTurnId });
      const send = () =>
        fetch('/api/public/realtime/transcript', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
      send().catch(() => {
        send().catch(() => {
          /* both attempts failed — the call continues, just without this turn logged */
        });
      });
    },
    [embedKey, visitorId]
  );

  const handleFunctionCall = useCallback(
    async (callId: string, query: string) => {
      const dc = dcRef.current;
      if (!dc || dc.readyState !== 'open') return;
      let output = '{"results":[]}';
      try {
        const response = await fetch('/api/public/realtime/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ embedKey, visitorId, threadId: threadIdRef.current, query }),
        });
        if (response.ok) {
          output = JSON.stringify(await response.json());
        }
      } catch {
        /* fall through with empty results — the model handles "no results" gracefully */
      }
      dc.send(
        JSON.stringify({
          type: 'conversation.item.create',
          item: { type: 'function_call_output', call_id: callId, output },
        })
      );
      dc.send(JSON.stringify({ type: 'response.create' }));
    },
    [embedKey, visitorId]
  );

  const handleServerEvent = useCallback(
    (raw: string) => {
      const event = parseRealtimeMessage(raw);
      if (!event) return;

      const errorMessage = extractErrorMessage(event);
      if (errorMessage) {
        setError(errorMessage);
        return;
      }

      const functionCall = extractFunctionCall(event);
      if (functionCall) {
        void handleFunctionCall(functionCall.callId, functionCall.query);
        return;
      }

      const turn = extractCompletedTurn(event);
      if (turn) {
        turnCounter.current += 1;
        setTranscript((current) => [
          ...current,
          { id: `t_${turnCounter.current}`, role: turn.role, content: turn.content },
        ]);
        postTranscript(turn.role, turn.content, turn.externalTurnId);
      }
    },
    [handleFunctionCall, postTranscript]
  );

  const end = useCallback(
    (reason: CallEndReason = 'visitor-ended') => {
      cleanup();
      setEndReason(reason);
      setState('ended');
    },
    [cleanup]
  );

  const start = useCallback(async () => {
    if (state !== 'idle' && state !== 'ended' && state !== 'error') return;
    setError('');
    setEndReason(null);
    setTranscript([]);
    setState('requesting-session');

    let micStream: MediaStream;
    try {
      // Request mic permission BEFORE minting the session — the ephemeral
      // client_secret TTL is as short as 60s, don't burn it on a permission dialog.
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError('Microphone access is required for a voice call.');
      setState('error');
      return;
    }
    micStreamRef.current = micStream;

    let storedThreadId: string | undefined;
    try {
      storedThreadId = window.localStorage.getItem(callThreadStorageKey(embedKey)) ?? undefined;
    } catch {
      storedThreadId = undefined;
    }

    let session: SessionMintResponse;
    try {
      const response = await fetch('/api/public/realtime/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ embedKey, visitorId, threadId: storedThreadId }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? 'Unable to start call');
      }
      session = (await response.json()) as SessionMintResponse;
    } catch (err) {
      micStream.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
      setError(err instanceof Error ? err.message : 'Unable to start call');
      setState('error');
      return;
    }

    threadIdRef.current = session.threadId;
    try {
      window.localStorage.setItem(callThreadStorageKey(embedKey), session.threadId);
    } catch {
      /* storage unavailable — call still works, just won't resume across reloads */
    }

    if (session.mock) {
      // A WebRTC handshake can't be meaningfully faked — surface this as an
      // immediate, clear state rather than attempting a connection that hangs.
      micStream.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
      setError('Voice calls are unavailable in this environment.');
      setState('error');
      return;
    }

    setState('connecting');

    try {
      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioElRef.current = audioEl;
      pc.ontrack = (event) => {
        audioEl.srcObject = event.streams[0] ?? null;
      };

      pc.addTrack(micStream.getTracks()[0], micStream);

      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;
      dc.addEventListener('message', (event) => handleServerEvent(event.data));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpResponse = await fetch(OPENAI_REALTIME_CALLS_URL, {
        method: 'POST',
        body: offer.sdp,
        headers: {
          Authorization: `Bearer ${session.clientSecret}`,
          'Content-Type': 'application/sdp',
        },
      });
      if (!sdpResponse.ok) {
        const detail = await sdpResponse.text().catch(() => '');
        throw new Error(
          detail ? `Unable to connect to the voice service: ${detail}` : 'Unable to connect to the voice service.',
        );
      }
      const answerSdp = await sdpResponse.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      setState('active');

      if (session.maxDurationSeconds) {
        durationTimerRef.current = setTimeout(() => {
          end('max-duration');
        }, session.maxDurationSeconds * 1000);
      }
    } catch (err) {
      cleanup();
      setError(err instanceof Error ? err.message : 'Unable to start call');
      setState('error');
    }
  }, [cleanup, embedKey, end, handleServerEvent, state, visitorId]);

  const toggleMute = useCallback(() => {
    const stream = micStreamRef.current;
    if (!stream) return;
    setMuted((current) => {
      const next = !current;
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  return {
    state,
    endReason,
    transcript,
    error,
    muted,
    start,
    end,
    // Exposed separately from `end` so callers can tear down the connection
    // on unmount without also calling setState on an unmounting component.
    cleanup,
    toggleMute,
    supported: isRealtimeCallSupported(),
  };
}
