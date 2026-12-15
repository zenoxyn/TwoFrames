import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, LogOut, Volume2, VolumeX } from 'lucide-react';
import type { BoothSession } from '../shared/types';

interface HeaderProps {
  session: BoothSession | null;
  copiedInvite: boolean;
  soundMuted: boolean;
  onToggleSound: () => void;
  onCopyInvite: () => void;
  onLeaveSession: () => void;
  onJumpToSection?: (mode: 'create' | 'join') => void;
}

export const Header: React.FC<HeaderProps> = ({
  session,
  copiedInvite,
  soundMuted,
  onToggleSound,
  onCopyInvite,
  onLeaveSession,
  onJumpToSection,
}) => {
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const cancelLeaveRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!session) setShowLeaveConfirm(false);
  }, [session]);

  useEffect(() => {
    if (!showLeaveConfirm) return;
    cancelLeaveRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowLeaveConfirm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLeaveConfirm]);

  const mobileSteps = [
    { id: 'waiting', label: 'Waiting Space' },
    { id: 'capturing', label: 'Photobooth' },
    { id: 'studio', label: 'Photo Strip' },
  ] as const;
  const currentMobileLabel =
    mobileSteps.find((step) => step.id === session?.phase)?.label ?? 'Waiting Space';

  return (
    <header className="w-full border-b border-[#EDE0E4] bg-[#FCF8F4]/95 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-11 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-display text-sm sm:text-2xl font-semibold tracking-tight text-[#3F2E36] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
        >
          <span>TwoFrames</span>
          <span aria-hidden="true" className="text-[#E97897] font-normal">
            ♡
          </span>
        </a>

        {/* Zone 2: Single-line Stage Progress or Nav Links */}
        {session ? (
          <nav
            aria-label="Session stages"
            className="hidden md:flex items-center gap-5 text-xs tracking-wide font-semibold text-[#755668]"
          >
            <span
              className={`whitespace-nowrap shrink-0 transition-colors ${
                session.phase === 'waiting'
                  ? 'text-[#3F2E36] underline decoration-[#F494AE] decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              01. Waiting Space
            </span>
            <span aria-hidden="true" className="text-[#D8C4CC]">
              /
            </span>
            <span
              className={`whitespace-nowrap shrink-0 transition-colors ${
                session.phase === 'capturing'
                  ? 'text-[#3F2E36] underline decoration-[#F494AE] decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              02. Photobooth
            </span>
            <span aria-hidden="true" className="text-[#D8C4CC]">
              /
            </span>
            <span
              className={`whitespace-nowrap shrink-0 transition-colors ${
                session.phase === 'studio'
                  ? 'text-[#3F2E36] underline decoration-[#F494AE] decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              03. Photo Strip
            </span>
          </nav>
        ) : (
          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#705963]"
          >
            <a
              href="#how-it-works"
              className="hover:text-[#3F2E36] hover:underline decoration-[#F494AE] decoration-2 underline-offset-6 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#layouts"
              className="hover:text-[#3F2E36] hover:underline decoration-[#F494AE] decoration-2 underline-offset-6 transition-colors whitespace-nowrap shrink-0"
            >
              Photo Strips
            </a>
            <button
              type="button"
              onClick={() => onJumpToSection?.('join')}
              className="hover:text-[#3F2E36] hover:underline decoration-[#F494AE] decoration-2 underline-offset-6 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Join Partner
            </button>
          </nav>
        )}

        {/* Zone 3: Single Primary Action + Sound Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={!soundMuted}
            aria-label={soundMuted ? 'Unmute photobooth sounds' : 'Mute photobooth sounds'}
            title={soundMuted ? 'Sound Off (tap to enable)' : 'Sound On (tap to mute)'}
            className={`h-9 w-9 sm:min-h-11 sm:min-w-11 inline-flex items-center justify-center p-2 rounded-full border transition-colors cursor-pointer ${
              soundMuted
                ? 'border-transparent text-[#755668] hover:text-[#3F2E36] hover:bg-white'
                : 'border-[#EDE0E4] text-[#3F2E36] bg-white hover:border-[#F494AE]'
            }`}
          >
            {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {session ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onCopyInvite}
                aria-label={copiedInvite ? 'Invite copied' : 'Copy invite link'}
                className="btn-cute h-9 w-9 px-0 sm:h-auto sm:w-auto sm:min-h-11 inline-flex items-center justify-center gap-1.5 sm:gap-2 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#3F2E36] bg-white border border-[#E6D5DC] hover:border-[#F494AE] hover:bg-[#FFF5F8] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#2F6B48]" />
                    <span className="hidden sm:inline">Invite Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">Copy Invite</span>
                  </>
                )}
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowLeaveConfirm(true)}
                  aria-label="Leave photobooth session"
                  aria-expanded={showLeaveConfirm}
                  aria-haspopup="dialog"
                  className="h-9 w-9 sm:min-h-11 sm:min-w-11 inline-flex items-center justify-center p-2 text-[#705963] hover:text-[#3F2E36] hover:bg-white rounded-full transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
                {showLeaveConfirm && (
                  <>
                    <div
                      aria-hidden="true"
                      onClick={() => setShowLeaveConfirm(false)}
                      className="fixed inset-0 z-10 cursor-default"
                    />
                    <div
                      role="dialog"
                      aria-label="Leave this booth?"
                      className="absolute right-0 top-[calc(100%+8px)] z-20 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#EDE0E4] bg-white p-4 shadow-[0_18px_38px_-18px_rgba(63,46,54,0.35)]"
                    >
                      <p className="text-sm font-semibold text-[#3F2E36]">Leave this booth?</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#755668]">
                        Photos in this session will be lost.
                      </p>
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          ref={cancelLeaveRef}
                          type="button"
                          onClick={() => setShowLeaveConfirm(false)}
                          className="min-h-11 px-4 rounded-full border border-[#EDE0E4] bg-[#FCF8F4] text-xs font-semibold text-[#3F2E36] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowLeaveConfirm(false);
                            onLeaveSession();
                          }}
                          className="min-h-11 px-4 rounded-full bg-[#7A2742] text-[#FCF8F4] text-xs font-semibold cursor-pointer"
                        >
                          Leave
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onJumpToSection?.('create')}
              className="btn-cute h-9 inline-flex items-center sm:h-auto px-3 sm:px-5 py-2 text-[11px] sm:text-sm font-semibold text-[#FCF8F4] bg-[#3F2E36] hover:bg-[#543E48] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create a Session
            </button>
          )}
        </div>
      </div>
      {session && (
        <nav
          aria-label="Session progress"
          className="md:hidden border-t border-[#EDE0E4] px-3 py-1 flex items-center justify-center gap-2 text-[9px] sm:text-[10px] font-semibold text-[#755668]"
        >
          <span className="inline-flex items-center gap-1.5" aria-hidden="true">
            {mobileSteps.map((step, idx) => (
              <span
                key={step.id}
                className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[8px] ${
                  session.phase === step.id
                    ? 'bg-[#3F2E36] text-[#FCF8F4]'
                    : 'bg-white border border-[#EDE0E4] text-[#755668]'
                }`}
              >
                {idx + 1}
              </span>
            ))}
          </span>
          <span aria-current="step" className="text-[#3F2E36]">
            {currentMobileLabel}
          </span>
          <span className="sr-only">
            Step{' '}
            {mobileSteps.findIndex((step) => step.id === session.phase) + 1} of{' '}
            {mobileSteps.length}: {currentMobileLabel}
          </span>
        </nav>
      )}
    </header>
  );
};
