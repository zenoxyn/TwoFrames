import React, { useMemo } from 'react';
import type { ReactionBurst } from '../shared/types';
import { REACTION_OPTIONS } from '../utils/sessionLogic';
import { CuteEmote } from './CuteEmote';

interface ReactionOverlayProps {
  reactions: ReactionBurst[];
}

const SPAWN_LANES = [22, 68, 38, 78, 52];
const DRIFT_PATTERN = [-14, 14, -8, 10, 0];

function hashBurstId(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export const ReactionOverlay: React.FC<ReactionOverlayProps> = ({ reactions }) => {
  const coordsById = useMemo(() => {
    const map = new Map<string, { left: number; drift: number }>();
    for (const burst of reactions) {
      const idx = hashBurstId(burst.id) % SPAWN_LANES.length;
      map.set(burst.id, {
        left: SPAWN_LANES[idx],
        drift: DRIFT_PATTERN[idx],
      });
    }
    return map;
  }, [reactions]);

  if (reactions.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="reaction-overlay"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center overflow-visible"
    >
      <div className="relative w-full max-w-lg h-56">
        {reactions.map((burst, burstIdx) => {
          const meta =
            REACTION_OPTIONS.find((item) => item.kind === burst.kind) ?? REACTION_OPTIONS[0];
          const styleMode = burst.senderEmoteStyle ?? 'kawaii';
          const coords = coordsById.get(burst.id) ?? {
            left: SPAWN_LANES[0],
            drift: DRIFT_PATTERN[0],
          };
          const leftPercent = coords.left;
          const driftX = coords.drift;
          // On mobile only the two most recent bursts stay visible.
          const hiddenOnMobile = burstIdx < reactions.length - 2;

          return (
            <div
              key={burst.id}
              style={{ left: `${leftPercent}%` }}
              className={`absolute bottom-0 -translate-x-1/2 ${hiddenOnMobile ? 'hidden sm:block' : ''}`}
            >
              <div
                className="animate-reaction-rise relative"
                style={{ ['--drift-x' as string]: `${driftX}px` }}
              >
                {/* Companion tiny Kawaii sparkles drifting gently off the bubble */}
                <span
                  aria-hidden="true"
                  className="animate-reaction-spark absolute -top-2 -left-3"
                  style={{ ['--spark-x' as string]: '-16px' }}
                >
                  <CuteEmote id="sparkle" styleMode={styleMode} size={13} />
                </span>
                <span
                  aria-hidden="true"
                  className="animate-reaction-spark absolute -top-3 -right-2"
                  style={{ ['--spark-x' as string]: '18px', animationDelay: '70ms' }}
                >
                  <CuteEmote id="heart" styleMode={styleMode} size={12} />
                </span>

                <div
                  data-testid="reaction-bubble"
                  style={{
                    backgroundColor: meta.bubbleBg,
                    borderColor: meta.bubbleBorder,
                  }}
                  className="animate-reaction-pop px-3.5 py-2 rounded-full border shadow-[0_12px_28px_-10px_rgba(63,46,54,0.22)] flex items-center gap-2 whitespace-nowrap"
                >
                  <CuteEmote id={burst.kind} styleMode={styleMode} size={24} />
                  <span className="text-xs font-semibold text-[#3F2E36] inline-flex items-center gap-1.5">
                    {burst.senderIcon && burst.senderIcon !== 'initial' && (
                      <CuteEmote id={burst.senderIcon} styleMode={styleMode} size={18} />
                    )}
                    <span>{burst.senderName}</span>
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
