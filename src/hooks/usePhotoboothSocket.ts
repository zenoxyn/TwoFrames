import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AvatarIconId,
  AvatarId,
  BoothSession,
  ClientMessage,
  EmoteStyle,
  FrameCount,
  Participant,
  ParticipantRole,
  ReactionBurst,
  ReactionKind,
  ServerMessage,
  StripSettings,
  TurnOrderPreset,
} from '../shared/types';

function getOrCreateParticipantId(): string {
  const key = 'twoframes_participant_id';
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `tf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `tf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function getSavedSessionRef(): { code: string; participantId: string } | null {
  try {
    const raw = window.sessionStorage.getItem('twoframes_active_session');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { code?: string; participantId?: string };
    if (parsed.code && parsed.participantId) {
      return { code: parsed.code, participantId: parsed.participantId };
    }
  } catch {
    // ignore storage failures
  }
  return null;
}

function saveSessionRef(code: string, participantId: string) {
  try {
    window.sessionStorage.setItem(
      'twoframes_active_session',
      JSON.stringify({ code, participantId })
    );
  } catch {
    // ignore storage failures
  }
}

export function clearSavedSessionRef() {
  try {
    window.sessionStorage.removeItem('twoframes_active_session');
  } catch {
    // ignore storage failures
  }
}

export function usePhotoboothSocket(onReactionBurst?: (reaction: ReactionBurst) => void) {
  const [participantId] = useState<string>(() => getOrCreateParticipantId());
  const [socketReady, setSocketReady] = useState(false);
  const [session, setSession] = useState<BoothSession | null>(null);
  const [yourRole, setYourRole] = useState<ParticipantRole | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionRef = useRef<BoothSession | null>(null);
  const silentRestoreRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const onReactionBurstRef = useRef(onReactionBurst);

  useEffect(() => {
    onReactionBurstRef.current = onReactionBurst;
  }, [onReactionBurst]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const sendMessage = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setError('Still connecting to the photobooth server. Please try again in a moment.');
      return false;
    }
    silentRestoreRef.current = false;
    setError(null);
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setSocketReady(true);
        setIsConnecting(false);
        setError(null);

        // Attempt automatic reconnect if we already belong to a session
        const activeCode = sessionRef.current?.code;
        if (activeCode) {
          silentRestoreRef.current = false;
          ws.send(
            JSON.stringify({
              type: 'session:reconnect',
              code: activeCode,
              participantId,
            } satisfies ClientMessage)
          );
        } else {
          const saved = getSavedSessionRef();
          const urlParams = new URLSearchParams(window.location.search);
          const urlCode = urlParams.get('session')?.trim().toUpperCase();
          if (saved && (!urlCode || urlCode === saved.code)) {
            silentRestoreRef.current = true;
            ws.send(
              JSON.stringify({
                type: 'session:reconnect',
                code: saved.code,
                participantId: saved.participantId,
              } satisfies ClientMessage)
            );
          }
        }
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const payload = JSON.parse(event.data as string) as ServerMessage;
          if (payload.type === 'session:state') {
            silentRestoreRef.current = false;
            setSession(payload.session);
            setYourRole(payload.yourRole);
            setError(null);
            saveSessionRef(payload.session.code, participantId);
          } else if (payload.type === 'reaction:burst') {
            const burst = payload.reaction;
            setReactions((prev) => {
              if (prev.some((item) => item.id === burst.id)) return prev;
              return [...prev.slice(-11), burst];
            });
            onReactionBurstRef.current?.(burst);
            window.setTimeout(() => {
              setReactions((prev) => prev.filter((item) => item.id !== burst.id));
            }, 2850);
          } else if (payload.type === 'error') {
            if (payload.code === 'NOT_FOUND' || payload.code === 'NOT_IN_SESSION') {
              clearSavedSessionRef();
              if (silentRestoreRef.current) {
                silentRestoreRef.current = false;
              } else {
                setError(payload.message);
              }
            } else {
              silentRestoreRef.current = false;
              setError(payload.message);
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setSocketReady(false);
        reconnectTimerRef.current = window.setTimeout(connect, 1400);
      };

      ws.onerror = () => {
        if (unmounted) return;
        setIsConnecting(false);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [participantId]);

  const createSession = useCallback(
    (
      name: string,
      avatar: AvatarId,
      avatarIcon: AvatarIconId = 'initial',
      emoteStyle: EmoteStyle = 'kawaii'
    ) => {
      return sendMessage({
        type: 'session:create',
        name,
        avatar,
        avatarIcon,
        emoteStyle,
        participantId,
      });
    },
    [participantId, sendMessage]
  );

  const joinSession = useCallback(
    (
      code: string,
      name: string,
      avatar: AvatarId,
      avatarIcon: AvatarIconId = 'initial',
      emoteStyle: EmoteStyle = 'kawaii'
    ) => {
      return sendMessage({
        type: 'session:join',
        code,
        name,
        avatar,
        avatarIcon,
        emoteStyle,
        participantId,
      });
    },
    [participantId, sendMessage]
  );

  const updateConfig = useCallback(
    (
      frameCount: FrameCount,
      turnOrderPreset: TurnOrderPreset,
      leadSequence?: ParticipantRole[]
    ) => {
      if (!sessionRef.current) return;
      sendMessage({
        type: 'session:update_config',
        code: sessionRef.current.code,
        participantId,
        frameCount,
        turnOrderPreset,
        leadSequence,
      });
    },
    [participantId, sendMessage]
  );

  const startPhotobooth = useCallback(() => {
    if (!sessionRef.current) return;
    sendMessage({
      type: 'session:start',
      code: sessionRef.current.code,
      participantId,
    });
  }, [participantId, sendMessage]);

  const setActivity = useCallback(
    (activity: Participant['activity']) => {
      if (!sessionRef.current) return;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'participant:activity',
            code: sessionRef.current.code,
            participantId,
            activity,
          } satisfies ClientMessage)
        );
      }
    },
    [participantId]
  );

  const sendReaction = useCallback(
    (kind: ReactionKind) => {
      if (!sessionRef.current) return;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'reaction:send',
            code: sessionRef.current.code,
            participantId,
            kind,
          } satisfies ClientMessage)
        );
      }
    },
    [participantId]
  );

  const submitHalfShot = useCallback(
    (frameIndex: number, imageDataUrl: string) => {
      if (!sessionRef.current) return;
      sendMessage({
        type: 'frame:submit_half',
        code: sessionRef.current.code,
        participantId,
        frameIndex,
        imageDataUrl,
      });
    },
    [participantId, sendMessage]
  );

  const advanceFrame = useCallback(() => {
    if (!sessionRef.current) return;
    sendMessage({
      type: 'frame:advance',
      code: sessionRef.current.code,
      participantId,
    });
  }, [participantId, sendMessage]);

  const requestRetake = useCallback(
    (frameIndex: number) => {
      if (!sessionRef.current) return;
      sendMessage({
        type: 'frame:request_retake',
        code: sessionRef.current.code,
        participantId,
        frameIndex,
      });
    },
    [participantId, sendMessage]
  );

  const updateStripSettings = useCallback(
    (stripSettings: StripSettings) => {
      if (!sessionRef.current) return;
      setSession((prev) => (prev ? { ...prev, stripSettings } : prev));
      sendMessage({
        type: 'strip:update_settings',
        code: sessionRef.current.code,
        participantId,
        stripSettings,
      });
    },
    [participantId, sendMessage]
  );

  const returnToStudio = useCallback(() => {
    if (!sessionRef.current) return;
    sendMessage({
      type: 'session:back_to_studio',
      code: sessionRef.current.code,
      participantId,
    });
  }, [participantId, sendMessage]);

  const leaveSession = useCallback(() => {
    const activeCode = sessionRef.current?.code;
    const ws = wsRef.current;
    if (activeCode && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'session:leave',
          code: activeCode,
          participantId,
        } satisfies ClientMessage)
      );
    }
    clearSavedSessionRef();
    setSession(null);
    setYourRole(null);
    setReactions([]);
    setError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('session');
    window.history.replaceState({}, '', url.toString());
  }, [participantId]);

  return {
    socketReady,
    isConnecting,
    session,
    yourRole,
    reactions,
    error,
    clearError: () => setError(null),
    createSession,
    joinSession,
    updateConfig,
    startPhotobooth,
    setActivity,
    sendReaction,
    submitHalfShot,
    advanceFrame,
    requestRetake,
    updateStripSettings,
    returnToStudio,
    leaveSession,
  };
}
