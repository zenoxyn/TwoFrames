import { useCallback, useEffect, useRef, useState } from 'react';
import { CuteToast } from './components/CuteToast';
import { EntryScreen } from './components/EntryScreen';
import { Header } from './components/Header';
import { PhotoboothStudio } from './components/PhotoboothStudio';
import { ReactionOverlay } from './components/ReactionOverlay';
import { StripCustomizer } from './components/StripCustomizer';
import { WaitingRoom } from './components/WaitingRoom';
import { usePhotoboothSocket } from './hooks/usePhotoboothSocket';
import type { ReactionBurst } from './shared/types';
import { normalizeSessionCode } from './utils/sessionLogic';
import {
  isSoundMuted,
  playReactionPop,
  playUnmuteConfirm,
  setSoundMuted,
  unlockBoothAudio,
} from './utils/soundEffects';

export default function App() {
  const handleReactionBurst = useCallback((reaction: ReactionBurst) => {
    playReactionPop(reaction.kind);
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
  const prevConnectedBothRef = useRef(false);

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
    setSoundMutedState((prev) => {
      const next = !prev;
      setSoundMuted(next);
      if (!next) {
        unlockBoothAudio();
        playUnmuteConfirm();
        showToast('Photobooth sounds on ♡');
      } else {
        showToast('Photobooth sounds muted');
      }
      return next;
    });
  }, [showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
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
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedInvite(true);
      showToast('Invite link copied! Send it to your partner ♡');
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleJumpToSection = (mode: 'create' | 'join') => {
    setEntryMode(mode);
    const el = document.getElementById('session-setup');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
        <EntryScreen
          initialMode={entryMode}
          initialCode={inviteCode}
          socketReady={socketReady}
          serverError={error}
          onClearError={clearError}
          onCreateSession={createSession}
          onJoinSession={joinSession}
        />
      ) : session.phase === 'waiting' ? (
        <WaitingRoom
          session={session}
          yourRole={yourRole}
          onUpdateConfig={updateConfig}
          onStartPhotobooth={startPhotobooth}
          onSendReaction={sendReaction}
          onShowToast={showToast}
        />
      ) : session.phase === 'capturing' ? (
        <PhotoboothStudio
          session={session}
          yourRole={yourRole}
          onSetActivity={setActivity}
          onSendReaction={sendReaction}
          onSubmitHalfShot={submitHalfShot}
          onAdvanceFrame={advanceFrame}
          onRequestRetake={requestRetake}
          onReturnToStudio={returnToStudio}
        />
      ) : (
        <StripCustomizer
          session={session}
          yourRole={yourRole}
          onUpdateSettings={updateStripSettings}
          onRequestRetake={requestRetake}
          onShowToast={showToast}
        />
      )}

      <ReactionOverlay reactions={reactions} />
      <CuteToast message={toastMessage} />
    </div>
  );
}
