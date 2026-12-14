import React from 'react';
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
  return (
    <header className="w-full border-b border-[#EDE0E4] bg-[#FCF8F4]/88 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            if (session) {
              e.preventDefault();
            }
          }}
          className="font-display text-lg sm:text-2xl font-semibold tracking-tight text-[#3F2E36] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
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
            className="hidden md:flex items-center gap-5 text-xs tracking-wide font-semibold text-[#8A717B]"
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
            className={`p-2 rounded-full border transition-colors cursor-pointer ${
              soundMuted
                ? 'border-transparent text-[#8A717B] hover:text-[#3F2E36] hover:bg-white'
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
                className="btn-cute inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#3F2E36] bg-white border border-[#E6D5DC] hover:border-[#F494AE] hover:bg-[#FFF5F8] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#2F6B48]" />
                    <span>Invite Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span>Copy Invite</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onLeaveSession}
                aria-label="Leave photobooth session"
                className="p-2 text-[#705963] hover:text-[#3F2E36] hover:bg-white rounded-full transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onJumpToSection?.('create')}
              className="btn-cute px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-[#FCF8F4] bg-[#3F2E36] hover:bg-[#543E48] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create a Session
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
