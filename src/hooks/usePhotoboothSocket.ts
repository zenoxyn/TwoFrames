import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AvatarIconId,
  AvatarId,
  BoothSession,
  EmoteStyle,
  FrameCount,
  Participant,
  ParticipantRole,
  ReactionBurst,
  ReactionKind,
  StripSettings,
  TurnOrderPreset,
} from '../shared/types';

const PARTICIPANT_ID_KEY = 'twoframes_participant_id';
const ACTIVE_SESSION_KEY = 'twoframes_active_session';
const TOKEN_KEY_PREFIX = 'twoframes_token:';
const POLL_INTERVAL_MS = 1000;
const HEALTH_RETRY_MS = 2000;
const SESSION_BUSY_RETRY_MS = 250;
const REACTION_PRUNE_MS = 30000;
// Only bursts this fresh fire the pop-sound callback; older ones are
// still appended for the overlay (which drops them as stale) but stay
// silent so a catch-up batch after a hidden tab is not a burst of pops.
const REACTION_FRESH_MS = 4000;

function generateParticipantId(): string {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  } catch {
    // fall through to the last-resort id below
  }
  return `tf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateParticipantId(): string {
  try {
    const local = window.localStorage.getItem(PARTICIPANT_ID_KEY);
    if (local) return local;
    // Migrate a participant id saved in sessionStorage (previous behaviour).
    const sessionScoped = window.sessionStorage.getItem(PARTICIPANT_ID_KEY);
    if (sessionScoped) {
      try {
        window.localStorage.setItem(PARTICIPANT_ID_KEY, sessionScoped);
      } catch {
        // ignore storage failures
      }
      return sessionScoped;
    }
    const generated = generateParticipantId();
    try {
      window.localStorage.setItem(PARTICIPANT_ID_KEY, generated);
    } catch {
      // ignore storage failures
    }
    return generated;
  } catch {
    return generateParticipantId();
  }
}

export function getSavedSessionRef(): { code: string; participantId: string } | null {
  try {
    const raw =
      window.sessionStorage.getItem(ACTIVE_SESSION_KEY) ??
      window.localStorage.getItem(ACTIVE_SESSION_KEY);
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
  const value = JSON.stringify({ code, participantId });
  try {
    window.sessionStorage.setItem(ACTIVE_SESSION_KEY, value);
  } catch {
    // ignore storage failures
  }
  try {
    window.localStorage.setItem(ACTIVE_SESSION_KEY, value);
  } catch {
    // ignore storage failures
  }
}

export function clearSavedSessionRef() {
  try {
    window.sessionStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // ignore storage failures
  }
  try {
    window.localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // ignore storage failures
  }
}

function tokenStorageKey(code: string): string {
  return `${TOKEN_KEY_PREFIX}${code}`;
}

function getStoredToken(code: string): string | null {
  try {
    return window.localStorage.getItem(tokenStorageKey(code));
  } catch {
    return null;
  }
}

function storeToken(code: string, token: string) {
  try {
    window.localStorage.setItem(tokenStorageKey(code), token);
  } catch {
    // ignore storage failures
  }
}

function removeStoredToken(code: string) {
  try {
    window.localStorage.removeItem(tokenStorageKey(code));
  } catch {
    // ignore storage failures
  }
}

async function readJsonBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object') {
    return value as Record<string, unknown>;
  }
  return null;
}

function apiErrorMessage(body: unknown, fallback: string): string {
  const root = asRecord(body);
  const errorObj = asRecord(root?.error);
  if (typeof errorObj?.message === 'string' && errorObj.message) return errorObj.message;
  if (typeof root?.message === 'string' && root.message) return root.message;
  return fallback;
}

function apiErrorCode(body: unknown): string | null {
  const root = asRecord(body);
  const errorObj = asRecord(root?.error);
  if (typeof errorObj?.code === 'string' && errorObj.code) return errorObj.code;
  if (typeof root?.code === 'string' && root.code) return root.code;
  return null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function deriveRoleForSession(
  session: BoothSession,
  candidateParticipantIds: string[]
): ParticipantRole | null {
  const candidates = candidateParticipantIds.filter(Boolean);
  if (candidates.length === 0) return null;
  const roles: ParticipantRole[] = ['A', 'B'];
  for (const role of roles) {
    const pid = session.participants[role]?.participantId;
    if (pid && candidates.includes(pid)) return role;
  }
  return null;
}

interface AuthResponseBody {
  code?: string;
  role?: ParticipantRole;
  yourRole?: ParticipantRole;
  token?: string;
  session?: BoothSession;
  rev?: number;
}

interface StateResponseBody {
  changed?: boolean;
  rev?: number;
  session?: BoothSession;
  reactions?: ReactionBurst[];
  role?: ParticipantRole;
  yourRole?: ParticipantRole;
}

interface ActionResponseBody {
  ok?: boolean;
  rev?: number;
  session?: BoothSession;
  reaction?: ReactionBurst;
}

interface UploadResponseBody {
  url?: string;
}

const SESSION_GONE_MESSAGE =
  'This photobooth session is no longer available. Create or join a new session.';

export function usePhotoboothSocket(onReactionBurst?: (reaction: ReactionBurst) => void) {
  const [participantId, setParticipantIdState] = useState<string>(() => getOrCreateParticipantId());
  const [socketReady, setSocketReady] = useState(false);
  const [session, setSession] = useState<BoothSession | null>(null);
  const [yourRole, setYourRole] = useState<ParticipantRole | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [activeToken, setActiveToken] = useState<string | null>(null);

  const sessionRef = useRef<BoothSession | null>(null);
  const participantIdRef = useRef<string>(participantId);
  const tokenRef = useRef<string | null>(null);
  const revRef = useRef<number>(0);
  const roleRef = useRef<ParticipantRole | null>(null);
  const silentRestoreRef = useRef(false);
  const onReactionBurstRef = useRef(onReactionBurst);
  const seenReactionIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    onReactionBurstRef.current = onReactionBurst;
  }, [onReactionBurst]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const rememberParticipantId = useCallback((pid: string) => {
    if (!pid) return;
    participantIdRef.current = pid;
    setParticipantIdState(pid);
    try {
      window.localStorage.setItem(PARTICIPANT_ID_KEY, pid);
    } catch {
      // ignore storage failures
    }
  }, []);

  const pruneReactions = useCallback(() => {
    setReactions((prev) => {
      const now = Date.now();
      const next = prev.filter(
        (item) =>
          !(
            typeof item.createdAt === 'number' &&
            Number.isFinite(item.createdAt) &&
            now - item.createdAt > REACTION_PRUNE_MS
          )
      );
      return next.length === prev.length ? prev : next;
    });
  }, []);

  const ingestReactions = useCallback((incoming: ReactionBurst[] | undefined) => {
    if (!incoming || incoming.length === 0) return;
    for (const burst of incoming) {
      if (!burst || typeof burst.id !== 'string' || !burst.id) continue;
      if (seenReactionIdsRef.current.has(burst.id)) continue;
      seenReactionIdsRef.current.add(burst.id);
      // A since=0 restore can return bursts from long ago; only surface
      // recent ones so a refresh does not replay a whole history of pops.
      const ageMs =
        typeof burst.createdAt === 'number' && Number.isFinite(burst.createdAt)
          ? Date.now() - burst.createdAt
          : 0;
      if (ageMs > REACTION_PRUNE_MS) {
        continue;
      }
      setReactions((prev) => {
        const now = Date.now();
        const fresh = prev.filter(
          (item) =>
            !(
              typeof item.createdAt === 'number' &&
              Number.isFinite(item.createdAt) &&
              now - item.createdAt > REACTION_PRUNE_MS
            )
        );
        if (fresh.some((item) => item.id === burst.id)) return fresh;
        return [...fresh.slice(-11), burst];
      });
      if (ageMs <= REACTION_FRESH_MS) {
        onReactionBurstRef.current?.(burst);
      }
    }
  }, []);

  const applyServerSession = useCallback(
    (nextSession: BoothSession, roleHint?: ParticipantRole | null) => {
      let role: ParticipantRole | null =
        roleHint === 'A' || roleHint === 'B' ? roleHint : roleRef.current;

      // A role remembered from a previous (different) session must not leak
      // into a new one when the server did not tell us our role.
      if (
        !roleHint &&
        sessionRef.current &&
        sessionRef.current.code !== nextSession.code
      ) {
        role = null;
      }

      if (!role || !nextSession.participants[role]) {
        const savedPid = getSavedSessionRef()?.participantId ?? '';
        const derived = deriveRoleForSession(nextSession, [
          participantIdRef.current,
          savedPid,
        ]);
        if (derived) role = derived;
      }

      if (role) {
        roleRef.current = role;
        setYourRole(role);
        // The participantId the server proved for our role is authoritative
        // (the other participant's id arrives empty and is never used).
        const provenPid = nextSession.participants[role]?.participantId;
        if (provenPid) rememberParticipantId(provenPid);
        saveSessionRef(nextSession.code, provenPid || participantIdRef.current);
      } else {
        saveSessionRef(nextSession.code, participantIdRef.current);
      }

      sessionRef.current = nextSession;
      setSession(nextSession);
    },
    [rememberParticipantId]
  );

  const clearSessionState = useCallback(
    (options?: { code?: string; message?: string; suppressError?: boolean }) => {
      const code = options?.code ?? sessionRef.current?.code;
      if (code) removeStoredToken(code);
      clearSavedSessionRef();
      tokenRef.current = null;
      setActiveToken(null);
      revRef.current = 0;
      seenReactionIdsRef.current.clear();
      sessionRef.current = null;
      setSession(null);
      roleRef.current = null;
      setYourRole(null);
      setReactions([]);
      if (options?.message && !options.suppressError) {
        setError(options.message);
      }
    },
    []
  );

  const applyAuthResponse = useCallback(
    (body: unknown, fallbackCode?: string): boolean => {
      const data = body as AuthResponseBody | null;
      const code =
        (typeof data?.code === 'string' && data.code) ||
        data?.session?.code ||
        fallbackCode ||
        '';
      if (!code || !data?.session) {
        setError('The photobooth server sent an unexpected response. Please try again.');
        return false;
      }
      if (typeof data?.rev === 'number' && Number.isFinite(data.rev)) {
        revRef.current = data.rev;
      }
      seenReactionIdsRef.current.clear();
      setReactions([]);
      if (typeof data?.token === 'string' && data.token) {
        storeToken(code, data.token);
        tokenRef.current = data.token;
        setActiveToken(data.token);
      }
      applyServerSession(data.session, data.role ?? data.yourRole ?? null);
      silentRestoreRef.current = false;
      setError(null);
      return true;
    },
    [applyServerSession]
  );

  // Health check drives socketReady (the name is kept for existing UI).
  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;
    let controller: AbortController | null = null;

    async function checkHealth(): Promise<void> {
      controller = new AbortController();
      try {
        const res = await fetch('/api/health', { signal: controller.signal });
        if (cancelled) return;
        if (res.ok) {
          // Require the actual JSON payload: a static-only server (vite
          // preview / dev:ui) answers /api/health with the SPA index.html
          // and HTTP 200, which must not be mistaken for a live API.
          const data: unknown = await res.json().catch(() => null);
          if (cancelled) return;
          if (
            data !== null &&
            typeof data === 'object' &&
            (data as { ok?: unknown }).ok === true
          ) {
            setSocketReady(true);
            setIsConnecting(false);
            return;
          }
        }
      } catch {
        if (cancelled) return;
      }
      if (cancelled) return;
      timer = window.setTimeout(() => {
        void checkHealth();
      }, HEALTH_RETRY_MS);
    }

    void checkHealth();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // Silent restore: a saved session code + stored token lets a refreshed
  // tab re-enter its session without showing the join form.
  useEffect(() => {
    const saved = getSavedSessionRef();
    if (!saved) return;
    const urlCode = new URLSearchParams(window.location.search)
      .get('session')
      ?.trim()
      .toUpperCase();
    if (urlCode && urlCode !== saved.code) return;

    const token = getStoredToken(saved.code);
    // No token: do not restore. The entry (join) form handles this case.
    if (!token) return;

    let cancelled = false;
    const controller = new AbortController();
    silentRestoreRef.current = true;

    void (async () => {
      try {
        const res = await fetch(
          `/api/sessions/${encodeURIComponent(saved.code)}/state?since=0`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
        if (cancelled) return;
        if (res.status === 401 || res.status === 404) {
          silentRestoreRef.current = false;
          clearSessionState({ code: saved.code, suppressError: true });
          return;
        }
        if (!res.ok) {
          silentRestoreRef.current = false;
          return;
        }
        const body = await readJsonBody(res);
        if (cancelled) return;
        const data = body as StateResponseBody | null;
        silentRestoreRef.current = false;
        // A newer create/join already won the race; never clobber it.
        if (sessionRef.current) return;
        if (!data?.session) return;
        if (typeof data.rev === 'number' && Number.isFinite(data.rev)) {
          revRef.current = data.rev;
        }
        tokenRef.current = token;
        setActiveToken(token);
        applyServerSession(data.session, data.role ?? data.yourRole ?? null);
        if (data.reactions) ingestReactions(data.reactions);
      } catch {
        if (!cancelled) silentRestoreRef.current = false;
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
    // Mount-only restore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sessionCode = session?.code ?? null;

  // Polling loop. Reads refs for rev/token so a session broadcast applied
  // by an action response does not restart the loop on every change.
  useEffect(() => {
    if (!sessionCode || !activeToken) return;
    const token = activeToken;

    let cancelled = false;
    let timer: number | null = null;
    let controller: AbortController | null = null;
    let inFlight = false;

    function schedule(ms: number = POLL_INTERVAL_MS): void {
      if (cancelled) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void pollOnce();
      }, ms);
    }

    async function pollOnce(): Promise<void> {
      if (cancelled || inFlight) return;
      if (document.hidden) {
        schedule(POLL_INTERVAL_MS);
        return;
      }
      inFlight = true;
      let shouldContinue = true;
      controller = new AbortController();
      const sinceRev = revRef.current;
      try {
        const res = await fetch(
          `/api/sessions/${encodeURIComponent(sessionCode as string)}/state?since=${sinceRev}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
        if (cancelled) {
          shouldContinue = false;
        } else if (res.status === 401 || res.status === 404) {
          const body = await readJsonBody(res);
          shouldContinue = false;
          if (!cancelled) {
            const suppress = silentRestoreRef.current;
            silentRestoreRef.current = false;
            clearSessionState({
              code: sessionCode as string,
              message: apiErrorMessage(body, SESSION_GONE_MESSAGE),
              suppressError: suppress,
            });
          }
        } else if (!res.ok) {
          // Transient server error: keep polling on the next tick.
          shouldContinue = true;
        } else {
          const body = await readJsonBody(res);
          if (cancelled) {
            shouldContinue = false;
          } else {
            const data = body as StateResponseBody | null;
            if (data?.changed) {
              const newRev =
                typeof data.rev === 'number' && Number.isFinite(data.rev)
                  ? data.rev
                  : sinceRev;
              // Skip a stale snapshot if an action response already
              // applied a newer revision while this poll was in flight.
              if (newRev >= revRef.current) {
                revRef.current = newRev;
                if (data.session) {
                  applyServerSession(data.session, data.role ?? data.yourRole ?? null);
                }
              }
              if (data.reactions) ingestReactions(data.reactions);
            } else {
              if (
                typeof data?.rev === 'number' &&
                Number.isFinite(data.rev) &&
                data.rev > revRef.current
              ) {
                revRef.current = data.rev;
              }
              pruneReactions();
            }
          }
        }
      } catch {
        // Aborts come from cleanup (cancelled); other failures are
        // transient and simply retry on the next tick.
        if (cancelled || controller?.signal.aborted) {
          shouldContinue = false;
        }
      } finally {
        inFlight = false;
      }
      if (shouldContinue && !cancelled) schedule(POLL_INTERVAL_MS);
    }

    function onVisibilityChange(): void {
      if (cancelled || document.hidden) return;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      void pollOnce();
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    void pollOnce();

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    sessionCode,
    activeToken,
    applyServerSession,
    clearSessionState,
    ingestReactions,
    pruneReactions,
  ]);

  const postAction = useCallback(
    async (action: Record<string, unknown>): Promise<boolean> => {
      const current = sessionRef.current;
      const token = tokenRef.current;
      if (!current) return false;
      if (!token) {
        setError('Still connecting to the photobooth server. Please try again in a moment.');
        return false;
      }
      silentRestoreRef.current = false;

      for (let attempt = 0; attempt < 2; attempt += 1) {
        let res: Response;
        try {
          res = await fetch(`/api/sessions/${encodeURIComponent(current.code)}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ intent: 'action', ...action }),
          });
        } catch {
          setError('Could not reach the photobooth server. Please try again.');
          return false;
        }

        const body = await readJsonBody(res);

        if (res.ok) {
          const data = body as ActionResponseBody | null;
          if (data && typeof data.rev === 'number' && Number.isFinite(data.rev)) {
            revRef.current = data.rev;
          }
          if (data?.session) {
            applyServerSession(data.session);
          }
          if (data?.reaction) {
            ingestReactions([data.reaction]);
          }
          setError(null);
          return true;
        }

        const code = apiErrorCode(body);
        if (res.status === 409 && code === 'SESSION_BUSY' && attempt === 0) {
          await delay(SESSION_BUSY_RETRY_MS);
          continue;
        }
        if (res.status === 401 || res.status === 404) {
          clearSessionState({
            code: current.code,
            message: apiErrorMessage(body, SESSION_GONE_MESSAGE),
          });
          return false;
        }
        setError(
          apiErrorMessage(body, 'Could not complete that action. Please try again.')
        );
        return false;
      }

      return false;
    },
    [applyServerSession, clearSessionState, ingestReactions]
  );

  const createSession = useCallback(
    async (
      name: string,
      avatar: AvatarId,
      avatarIcon: AvatarIconId = 'initial',
      emoteStyle: EmoteStyle = 'kawaii'
    ): Promise<boolean> => {
      silentRestoreRef.current = false;
      let res: Response;
      try {
        res = await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            avatar,
            avatarIcon,
            emoteStyle,
            participantId: participantIdRef.current,
          }),
        });
      } catch {
        setError('Could not reach the photobooth server. Please try again.');
        return false;
      }
      const body = await readJsonBody(res);
      if (!res.ok) {
        setError(
          apiErrorMessage(body, 'Could not create a session. Please try again.')
        );
        return false;
      }
      return applyAuthResponse(body);
    },
    [applyAuthResponse]
  );

  const joinSession = useCallback(
    async (
      code: string,
      name: string,
      avatar: AvatarId,
      avatarIcon: AvatarIconId = 'initial',
      emoteStyle: EmoteStyle = 'kawaii'
    ): Promise<boolean> => {
      silentRestoreRef.current = false;
      let res: Response;
      try {
        res = await fetch(`/api/sessions/${encodeURIComponent(code)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            intent: 'join',
            name,
            avatar,
            avatarIcon,
            emoteStyle,
            participantId: participantIdRef.current,
          }),
        });
      } catch {
        setError('Could not reach the photobooth server. Please try again.');
        return false;
      }
      const body = await readJsonBody(res);
      if (!res.ok) {
        setError(apiErrorMessage(body, 'Could not join that session. Please try again.'));
        return false;
      }
      return applyAuthResponse(body, code);
    },
    [applyAuthResponse]
  );

  const updateConfig = useCallback(
    async (
      frameCount: FrameCount,
      turnOrderPreset: TurnOrderPreset,
      leadSequence?: ParticipantRole[]
    ): Promise<boolean> => {
      if (!sessionRef.current) return false;
      return postAction({
        type: 'session:update_config',
        frameCount,
        turnOrderPreset,
        leadSequence,
      });
    },
    [postAction]
  );

  const startPhotobooth = useCallback(async (): Promise<boolean> => {
    if (!sessionRef.current) return false;
    return postAction({ type: 'session:start' });
  }, [postAction]);

  const setActivity = useCallback(
    async (activity: Participant['activity']): Promise<boolean> => {
      if (!sessionRef.current) return false;
      return postAction({ type: 'participant:activity', activity });
    },
    [postAction]
  );

  const sendReaction = useCallback(
    async (kind: ReactionKind): Promise<boolean> => {
      if (!sessionRef.current) return false;
      return postAction({ type: 'reaction:send', kind });
    },
    [postAction]
  );

  const submitHalfShot = useCallback(
    async (frameIndex: number, imageDataUrl: string): Promise<boolean> => {
      const current = sessionRef.current;
      const token = tokenRef.current;
      if (!current) return false;
      if (!token) {
        setError('Still connecting to the photobooth server. Please try again in a moment.');
        return false;
      }
      silentRestoreRef.current = false;

      let imageUrl: string | null = null;
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ code: current.code, imageDataUrl }),
        });
        const body = await readJsonBody(res);
        if (res.status === 401 || res.status === 404) {
          clearSessionState({
            code: current.code,
            message: apiErrorMessage(body, SESSION_GONE_MESSAGE),
          });
          return false;
        }
        if (!res.ok) {
          setError(apiErrorMessage(body, 'Could not upload your photo. Please try again.'));
          return false;
        }
        imageUrl = (body as UploadResponseBody | null)?.url ?? null;
      } catch {
        setError('Could not upload your photo. Please try again.');
        return false;
      }
      if (!imageUrl) {
        setError('Could not upload your photo. Please try again.');
        return false;
      }
      return postAction({ type: 'frame:submit_half', frameIndex, imageUrl });
    },
    [clearSessionState, postAction]
  );

  const advanceFrame = useCallback(async (): Promise<boolean> => {
    if (!sessionRef.current) return false;
    return postAction({ type: 'frame:advance' });
  }, [postAction]);

  const requestRetake = useCallback(
    async (frameIndex: number): Promise<boolean> => {
      if (!sessionRef.current) return false;
      return postAction({ type: 'frame:request_retake', frameIndex });
    },
    [postAction]
  );

  const updateStripSettings = useCallback(
    async (stripSettings: StripSettings): Promise<boolean> => {
      const snapshot = sessionRef.current;
      if (!snapshot) return false;
      // Optimistic: show the change immediately, roll back on failure.
      const optimistic: BoothSession = { ...snapshot, stripSettings };
      sessionRef.current = optimistic;
      setSession(optimistic);
      const ok = await postAction({ type: 'strip:update_settings', stripSettings });
      if (!ok) {
        // postAction may already have cleared the session (401/404);
        // only roll back when this session is still the active one.
        if (sessionRef.current?.code === snapshot.code) {
          sessionRef.current = snapshot;
          setSession(snapshot);
          setError('Your strip settings were not saved. Please try again.');
        }
        return false;
      }
      return true;
    },
    [postAction]
  );

  const returnToStudio = useCallback(async (): Promise<boolean> => {
    if (!sessionRef.current) return false;
    return postAction({ type: 'session:back_to_studio' });
  }, [postAction]);

  const leaveSession = useCallback(() => {
    const activeCode = sessionRef.current?.code;
    const token = tokenRef.current;
    if (activeCode && token) {
      // Best effort: the tab may be unloading, so keepalive and do not await.
      void fetch(`/api/sessions/${encodeURIComponent(activeCode)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ intent: 'action', type: 'session:leave' }),
        keepalive: true,
      }).catch(() => {
        // ignore leave failures; local state is cleared regardless
      });
    }
    silentRestoreRef.current = false;
    clearSessionState({ code: activeCode });
    setError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('session');
    window.history.replaceState({}, '', url.toString());
  }, [clearSessionState]);

  return {
    participantId,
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
