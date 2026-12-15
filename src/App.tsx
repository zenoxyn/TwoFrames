import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { CuteToast } from './components/CuteToast';
import { EntryScreen } from './components/EntryScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { ReactionOverlay } from './components/ReactionOverlay';
import { WaitingRoom } from './components/WaitingRoom';
import { usePhotoboothSocket } from './hooks/usePhotoboothSocket';
import type { ReactionBurst } from './shared/types';
import { normalizeSessionCode } from './utils/sessionLogic';
import {
  installAudioUnlockListeners,
  isSoundMuted,
  playReactionPop,
  playUnmuteConfirm,
  setSoundMuted,
  unlockBoothAudio,
} from './utils/soundEffects';

const PhotoboothStudio = lazy(() =>
  import('./components/PhotoboothStudio').then((module) => ({
    default: module.PhotoboothStudio,
  }))
);

const StripCustomizer = lazy(() =>
  import('./components/StripCustomizer').then((module) => ({
    default: module.StripCustomizer,
  }))
);

function PhaseLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="max-w-3xl mx-auto px-5 sm:px-8 py-16 flex flex-col items-center gap-3 text-center"
    >
      <div
        aria-hidden="true"
        className="w-8 h-8 rounded-full border-2 border-[#F494AE] border-t-transparent animate-spin"
      />
      <p className="text-sm font-medium text-[#7D636F]">Opening the photobooth…</p>
    </div>
  );
}

/** Clipboard fallback: textarea select + execCommand, then prompt. */
function fallbackCopyText(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    document.body.removeChild(textarea);
    if (copied) return true;
  } catch {
    // fall through to prompt
  }
  try {
    const prompted = window.prompt('Copy this invite link:', text);
    return prompted !== null;
  } catch {
    return false;
  }
}

export default function App() {
  // Polling can deliver several reaction bursts in one batch; stagger their
  // pop sounds 275ms apart to match the overlay's queued visual release
  // instead of firing them all in the same tick.
  const nextPopAtRef = useRef(0);
  const popTimersRef = useRef<number[]>([]);
  const handleReactionBurst = useCallback((reaction: ReactionBurst) => {
    const now = Date.now();
    const at = Math.max(now, nextPopAtRef.current);
    nextPopAtRef.current = at + 275;
    const timer = window.setTimeout(() => {
      popTimersRef.current = popTimersRef.current.filter((t) => t !== timer);
      playReactionPop(reaction.kind);
    }, at - now);
    popTimersRef.current.push(timer);
  }, []);

  useEffect(() => {
    const timers = popTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const {
    socketReady,
    session,
    yourRole,
    reactions,
    error,
    clearError,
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
  } = usePhotoboothSocket(handleReactionBurst);

  const [entryMode, setEntryMode] = useState<'create' | 'join'>('create');
  const [inviteCode, setInviteCode] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [soundMutedState, setSoundMutedState] = useState<boolean>(() => isSoundMuted());

  const toastTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const prevConnectedBothRef = useRef(false);
  const prevPhaseKeyRef = useRef<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = !soundMutedState;
    setSoundMutedState(next);
    setSoundMuted(next);
    if (!next) {
      unlockBoothAudio();
      playUnmuteConfirm();
      showToast('Photobooth sounds on ♡');
    } else {
      showToast('Photobooth sounds muted');
    }
  }, [showToast, soundMutedState]);

  // Prime the AudioContext on the first user gesture (one-time listeners).
  useEffect(() => {
    installAudioUnlockListeners();
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionCodeParam = params.get('session');
    if (sessionCodeParam) {
      const normalized = normalizeSessionCode(sessionCodeParam);
      if (normalized) {
        setInviteCode(normalized);
        setEntryMode('join');
      }
    }
  }, []);

  // Keep URL query param synced when inside a session so refreshing or copying link works smoothly
  useEffect(() => {
    if (!session) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('session') !== session.code) {
      url.searchParams.set('session', session.code);
      window.history.replaceState({}, '', url.toString());
    }
  }, [session]);

  const phaseKey = session ? `${session.phase}-${session.code}` : 'entry';

  // Move focus to the new phase's heading when the phase changes so screen
  // reader / keyboard users land at the top of the new screen. Lazy phases
  // render a fallback first, so retry briefly until a heading appears.
  useEffect(() => {
    // Initial mount: don't steal focus to the heading (and don't outline it).
    // Screen readers start at the top of the page anyway; only move focus
    // when the phase actually changes after first render.
    if (prevPhaseKeyRef.current === null) {
      prevPhaseKeyRef.current = phaseKey;
      return;
    }
    if (prevPhaseKeyRef.current === phaseKey) return;
    prevPhaseKeyRef.current = phaseKey;

    const tryFocusHeading = (): boolean => {
      const root = document.querySelector('[data-phase]');
      const heading = root?.querySelector<HTMLElement>('h1, h2');
      if (!heading) return false;
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
      return true;
    };

    if (tryFocusHeading()) return;
    let attempts = 0;
    const retryTimer = window.setInterval(() => {
      attempts += 1;
      if (tryFocusHeading() || attempts >= 10) {
        window.clearInterval(retryTimer);
      }
    }, 100);
    return () => window.clearInterval(retryTimer);
  }, [phaseKey]);

  // Trigger a sweet toast notification when both partners become connected
  useEffect(() => {
    const bothNow = Boolean(
      session?.participants.A?.connected && session?.participants.B?.connected
    );
    if (bothNow && !prevConnectedBothRef.current && session?.phase === 'waiting') {
      showToast("Yay! You're both here! ♡");
    }
    prevConnectedBothRef.current = bothNow;
  }, [session?.participants.A?.connected, session?.participants.B?.connected, session?.phase, showToast]);

  const handleCopyInvite = async () => {
    if (!session) return;
    const url = new URL(window.location.href);
    url.searchParams.set('session', session.code);
    const text = url.toString();

    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = fallbackCopyText(text);
    }

    if (copied) {
      setCopiedInvite(true);
      showToast('Invite link copied! Send it to your partner ♡');
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopiedInvite(false);
        copiedTimerRef.current = null;
      }, 1800);
    } else {
      setCopiedInvite(false);
      showToast(`Copy failed — your invite code is ${session.code}. Please copy the link manually.`);
    }
  };

  const handleJumpToSection = (mode: 'create' | 'join') => {
    setEntryMode(mode);
    const el = document.getElementById('session-setup');
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
    const focusTarget =
      document.querySelector<HTMLElement>('#session-setup input') ??
      (el instanceof HTMLElement ? el : null);
    if (focusTarget) {
      if (!focusTarget.hasAttribute('tabindex') && focusTarget.id === 'session-setup') {
        focusTarget.setAttribute('tabindex', '-1');
      }
      focusTarget.focus({ preventScroll: true });
    }
  };

  return (
    <div
      data-phase={session ? session.phase : 'entry'}
      className="min-h-screen overflow-x-clip bg-transparent text-[#3F2E36]"
    >
      <Header
        session={session}
        copiedInvite={copiedInvite}
        soundMuted={soundMutedState}
        onToggleSound={handleToggleSound}
        onCopyInvite={handleCopyInvite}
        onLeaveSession={leaveSession}
        onJumpToSection={handleJumpToSection}
      />

      {error && session && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="bg-[#FFF0F4] border border-[#F494AE] text-[#7A2742] text-sm font-medium rounded-2xl px-4 py-3 flex items-center justify-between gap-4"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {!session || !yourRole ? (
        <ErrorBoundary resetKey={phaseKey}>
          <EntryScreen
            initialMode={entryMode}
            initialCode={inviteCode}
            socketReady={socketReady}
            serverError={error}
            onClearError={clearError}
            onCreateSession={createSession}
            onJoinSession={joinSession}
          />
        </ErrorBoundary>
      ) : session.phase === 'waiting' ? (
        <ErrorBoundary resetKey={phaseKey}>
          <WaitingRoom
            session={session}
            yourRole={yourRole}
            onUpdateConfig={updateConfig}
            onStartPhotobooth={startPhotobooth}
            onSendReaction={sendReaction}
            onShowToast={showToast}
            socketReady={socketReady}
          />
        </ErrorBoundary>
      ) : session.phase === 'capturing' ? (
        <ErrorBoundary resetKey={phaseKey}>
          <Suspense fallback={<PhaseLoadingFallback />}>
            <PhotoboothStudio
              session={session}
              yourRole={yourRole}
              onSetActivity={setActivity}
              onSendReaction={sendReaction}
              onSubmitHalfShot={submitHalfShot}
              onAdvanceFrame={advanceFrame}
              onRequestRetake={requestRetake}
              onReturnToStudio={returnToStudio}
              socketReady={socketReady}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <ErrorBoundary resetKey={phaseKey}>
          <Suspense fallback={<PhaseLoadingFallback />}>
            <StripCustomizer
              session={session}
              yourRole={yourRole}
              onUpdateSettings={updateStripSettings}
              onRequestRetake={requestRetake}
              onShowToast={showToast}
              onSendReaction={sendReaction}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      <ReactionOverlay reactions={reactions} />
      <CuteToast message={toastMessage} />
    </div>
  );
}
