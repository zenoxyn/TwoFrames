import React, { useEffect, useRef, useState } from 'react';
import type { EmoteStyle, ReactionKind } from '../shared/types';
import { REACTION_OPTIONS } from '../utils/sessionLogic';
import { unlockBoothAudio } from '../utils/soundEffects';
import { CuteEmote } from './CuteEmote';

interface ReactionBarProps {
  onSendReaction: (kind: ReactionKind) => boolean | Promise<boolean> | void;
  emoteStyle?: EmoteStyle;
  compact?: boolean;
  socketReady?: boolean;
}

// One global throttle across all kinds, matching the server's 300ms
// global drop: taps inside the window are ignored entirely (no pop).
const REACTION_THROTTLE_MS = 300;

export const ReactionBar: React.FC<ReactionBarProps> = ({
  onSendReaction,
  emoteStyle = 'kawaii',
  compact = false,
  socketReady = true,
}) => {
  const lastAcceptedAtRef = useRef(0);
  const sendInFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const popTimeoutRef = useRef<number | undefined>(undefined);
  const [poppingButton, setPoppingButton] = useState<{ kind: ReactionKind; tick: number } | null>(
    null
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (popTimeoutRef.current) window.clearTimeout(popTimeoutRef.current);
    };
  }, []);

  const handleTap = async (kind: ReactionKind) => {
    if (!socketReady) return;
    if (sendInFlightRef.current) return;
    if (Date.now() - lastAcceptedAtRef.current < REACTION_THROTTLE_MS) return;
    unlockBoothAudio();
    sendInFlightRef.current = true;
    let result: boolean | void;
    try {
      result = await onSendReaction(kind);
    } catch {
      result = false;
    } finally {
      sendInFlightRef.current = false;
    }
    // Only an accepted send pops (and starts the throttle window); a
    // failed send (e.g. disconnected) shows no pop and consumes nothing.
    if (result === false) return;
    lastAcceptedAtRef.current = Date.now();
    if (!mountedRef.current) return;
    const tick = Date.now();
    setPoppingButton({ kind, tick });
    if (popTimeoutRef.current) window.clearTimeout(popTimeoutRef.current);
    popTimeoutRef.current = window.setTimeout(() => {
      if (mountedRef.current) setPoppingButton(null);
    }, 600);
  };

  return (
    <div
      role="group"
      aria-label="Send cute live reaction"
      className={`inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 sm:gap-2 ${
        compact ? '' : 'sm:bg-white/95 sm:border sm:border-[#EDE0E4] sm:rounded-full sm:px-3.5 sm:py-1.5 sm:shadow-[0_8px_22px_-18px_rgba(63,46,54,0.14)]'
      }`}
    >
      <span className="hidden sm:inline text-[11px] sm:text-xs font-medium text-[#755668] px-1 whitespace-nowrap">
        Send love:
      </span>
      {REACTION_OPTIONS.map((item) => {
        const isPopping = poppingButton?.kind === item.kind;
        return (
          <button
            key={item.kind}
            type="button"
            onClick={() => void handleTap(item.kind)}
            disabled={!socketReady}
            aria-label={`Send ${item.label} reaction`}
            title={item.label}
            className="btn-cute group h-9 min-h-9 w-9 justify-center px-0 sm:h-auto sm:min-h-11 sm:w-auto sm:px-3 rounded-full bg-[#FCF8F4] hover:bg-[#FFF0F4] border border-[#EDE0E4] hover:border-[#F494AE] text-xs font-semibold text-[#3F2E36] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span
              key={isPopping ? poppingButton.tick : 'idle'}
              className={`inline-flex transition-transform duration-200 group-hover:scale-110 ${
                isPopping ? 'animate-reaction-jelly' : ''
              }`}
            >
              <CuteEmote id={item.kind} styleMode={emoteStyle} size={21} />
            </span>
            <span className="hidden sm:inline">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
