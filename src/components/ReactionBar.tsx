import React, { useEffect, useRef, useState } from 'react';
import type { EmoteStyle, ReactionKind } from '../shared/types';
import { REACTION_OPTIONS } from '../utils/sessionLogic';
import { unlockBoothAudio } from '../utils/soundEffects';
import { CuteEmote } from './CuteEmote';

interface ReactionBarProps {
  onSendReaction: (kind: ReactionKind) => void;
  emoteStyle?: EmoteStyle;
  compact?: boolean;
  socketReady?: boolean;
}

export const ReactionBar: React.FC<ReactionBarProps> = ({
  onSendReaction,
  emoteStyle = 'kawaii',
  compact = false,
  socketReady = true,
}) => {
  const lastTapByKindRef = useRef<Map<ReactionKind, number>>(new Map());
  const popTimeoutRef = useRef<number | undefined>(undefined);
  const [poppingButton, setPoppingButton] = useState<{ kind: ReactionKind; tick: number } | null>(
    null
  );

  useEffect(() => {
    return () => {
      if (popTimeoutRef.current) window.clearTimeout(popTimeoutRef.current);
    };
  }, []);

  const handleTap = (kind: ReactionKind) => {
    if (!socketReady) return;
    const now = Date.now();
    const lastTap = lastTapByKindRef.current.get(kind) ?? 0;
    if (now - lastTap < 110) return;
    lastTapByKindRef.current.set(kind, now);
    unlockBoothAudio();
    setPoppingButton({ kind, tick: now });
    if (popTimeoutRef.current) window.clearTimeout(popTimeoutRef.current);
    popTimeoutRef.current = window.setTimeout(() => setPoppingButton(null), 600);
    onSendReaction(kind);
  };

  return (
    <div
      role="group"
      aria-label="Send cute live reaction"
      className={`inline-flex flex-wrap items-center justify-center gap-2 ${
        compact ? '' : 'bg-white/95 border border-[#EDE0E4] rounded-2xl sm:rounded-full px-3.5 py-2 sm:py-1.5 shadow-[0_8px_22px_-18px_rgba(63,46,54,0.14)]'
      }`}
    >
      <span className="text-xs font-medium text-[#755668] px-1 whitespace-nowrap">
        Send love:
      </span>
      {REACTION_OPTIONS.map((item) => {
        const isPopping = poppingButton?.kind === item.kind;
        return (
          <button
            key={item.kind}
            type="button"
            onClick={() => handleTap(item.kind)}
            disabled={!socketReady}
            aria-label={`Send ${item.label} reaction`}
            className="btn-cute group min-h-11 px-3 rounded-full bg-[#FCF8F4] hover:bg-[#FFF0F4] border border-[#EDE0E4] hover:border-[#F494AE] text-xs font-semibold text-[#3F2E36] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span
              key={isPopping ? poppingButton.tick : 'idle'}
              className={`inline-flex transition-transform duration-200 group-hover:scale-110 ${
                isPopping ? 'animate-reaction-jelly' : ''
              }`}
            >
              <CuteEmote id={item.kind} styleMode={emoteStyle} size={21} />
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
