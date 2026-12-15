import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactionBurst } from '../shared/types';
import { REACTION_OPTIONS } from '../utils/sessionLogic';
import { CuteEmote } from './CuteEmote';

interface ReactionOverlayProps {
  reactions: ReactionBurst[];
}

interface DisplayedBurst {
  burst: ReactionBurst;
  releasedAt: number;
}

const SPAWN_LANES = [22, 68, 38, 78, 52];
const DRIFT_PATTERN = [-14, 14, -8, 10, 0];
// Staggered release: at most one queued burst is shown every 275ms so a
// 1s poll that batches several reactions does not mount them all at once.
const RELEASE_INTERVAL_MS = 275;
// Queued bursts older than this at release time are dropped silently
// (stale after a hidden tab or a long poll catches up in one batch).
const MAX_BURST_AGE_AT_RELEASE_MS = 3500;
// Each displayed burst lives for its rise animation before being swept.
const DISPLAY_DURATION_MS = 2850;
const MAX_DISPLAYED = 6;
// Remember seen ids well past the hook's 30s prune window so the same
// burst reappearing in the prop array is never queued twice.
const SEEN_RETENTION_MS = 35000;

function hashBurstId(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function burstTime(burst: ReactionBurst): number {
  return typeof burst.createdAt === 'number' && Number.isFinite(burst.createdAt)
    ? burst.createdAt
    : 0;
}

export const ReactionOverlay: React.FC<ReactionOverlayProps> = ({ reactions }) => {
  const queueRef = useRef<ReactionBurst[]>([]);
  const displayedRef = useRef<DisplayedBurst[]>([]);
  const seenRef = useRef<Map<string, number>>(new Map());
  const lastReleaseAtRef = useRef(0);
  const [displayed, setDisplayed] = useState<DisplayedBurst[]>([]);

  // Sweep expired bursts, drop stale queued heads, then release at most
  // one fresh burst if the release window has elapsed. Runs on the
  // interval and right after ingestion so a lone burst shows immediately.
  const releaseTick = useCallback(() => {
    const now = Date.now();

    seenRef.current.forEach((createdAt, id) => {
      if (now - createdAt > SEEN_RETENTION_MS) seenRef.current.delete(id);
    });

    let nextDisplayed = displayedRef.current;
    let changed = false;

    const alive = nextDisplayed.filter((item) => now - item.releasedAt < DISPLAY_DURATION_MS);
    if (alive.length !== nextDisplayed.length) {
      nextDisplayed = alive;
      changed = true;
    }

    while (queueRef.current.length > 0) {
      const head = queueRef.current[0];
      const headTime = burstTime(head);
      if (headTime === 0 || now - headTime < MAX_BURST_AGE_AT_RELEASE_MS) break;
      queueRef.current.shift();
    }

    if (
      queueRef.current.length > 0 &&
      now - lastReleaseAtRef.current >= RELEASE_INTERVAL_MS
    ) {
      const burst = queueRef.current.shift() as ReactionBurst;
      lastReleaseAtRef.current = now;
      nextDisplayed = [...nextDisplayed, { burst, releasedAt: now }].slice(-MAX_DISPLAYED);
      changed = true;
    }

    if (changed) {
      displayedRef.current = nextDisplayed;
      setDisplayed(nextDisplayed);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(releaseTick, RELEASE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [releaseTick]);

  // Ingest: new bursts from the prop enter the FIFO queue (sorted by
  // createdAt). Once queued/displayed the overlay owns the burst's
  // lifecycle, even if the hook later prunes it from the prop.
  useEffect(() => {
    if (!reactions || reactions.length === 0) return;
    let added = false;
    const sorted = [...reactions].sort((a, b) => burstTime(a) - burstTime(b));
    for (const burst of sorted) {
      if (!burst || typeof burst.id !== 'string' || !burst.id) continue;
      if (seenRef.current.has(burst.id)) continue;
      seenRef.current.set(burst.id, burstTime(burst) || Date.now());
      queueRef.current.push(burst);
      added = true;
    }
    if (added) {
      queueRef.current.sort((a, b) => burstTime(a) - burstTime(b));
      releaseTick();
    }
  }, [reactions, releaseTick]);

  const coordsById = useMemo(() => {
    const map = new Map<string, { left: number; drift: number }>();
    for (const item of displayed) {
      const burst = item.burst;
      const idx = hashBurstId(burst.id) % SPAWN_LANES.length;
      map.set(burst.id, {
        left: SPAWN_LANES[idx],
        drift: DRIFT_PATTERN[idx],
      });
    }
    return map;
  }, [displayed]);

  if (displayed.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="reaction-overlay"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center overflow-visible"
    >
      <div className="relative w-full max-w-lg h-56">
        {displayed.map((item, burstIdx) => {
          const burst = item.burst;
          const meta =
            REACTION_OPTIONS.find((opt) => opt.kind === burst.kind) ?? REACTION_OPTIONS[0];
          const styleMode = burst.senderEmoteStyle ?? 'kawaii';
          const coords = coordsById.get(burst.id) ?? {
            left: SPAWN_LANES[0],
            drift: DRIFT_PATTERN[0],
          };
          const leftPercent = coords.left;
          const driftX = coords.drift;
          // On mobile only the two most recent bursts stay visible.
          const hiddenOnMobile = burstIdx < displayed.length - 2;

          return (
            <div
              key={burst.id}
              // Visual-only clamp: keep burst centers >=108px from the
              // container edges so bubble + rise drift (+-14px) + pop
              // scale stays on-screen at 320px. Non-binding at sm+
              // (512px container: lanes 22%/78% = 113px/399px, inside
              // the [108px, 100%-108px] range).
              style={{
                left: `clamp(108px, ${leftPercent}%, calc(100% - 108px))`,
              }}
              className={`absolute bottom-0 -translate-x-1/2 ${hiddenOnMobile ? 'hidden sm:block' : ''}`}
            >
              <div
                className="animate-reaction-rise relative"
                style={{ ['--drift-x' as string]: `${driftX}px` }}
              >
                {/* Companion tiny Kawaii sparkles drifting gently off the bubble */}
                <span
                  aria-hidden="true"
                  className="animate-reaction-spark absolute -top-2 -left-3 hidden sm:block"
                  style={{ ['--spark-x' as string]: '-16px' }}
                >
                  <CuteEmote id="sparkle" styleMode={styleMode} size={13} />
                </span>
                <span
                  aria-hidden="true"
                  className="animate-reaction-spark absolute -top-3 -right-2 hidden sm:block"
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
                  className="animate-reaction-pop max-w-[160px] sm:max-w-none px-3.5 py-2 rounded-full border shadow-[0_12px_28px_-10px_rgba(63,46,54,0.22)] flex items-center gap-2 whitespace-nowrap"
                >
                  <CuteEmote id={burst.kind} styleMode={styleMode} size={24} />
                  <span className="text-xs font-semibold text-[#3F2E36] inline-flex items-center gap-1.5 min-w-0">
                    {burst.senderIcon && burst.senderIcon !== 'initial' && (
                      <CuteEmote id={burst.senderIcon} styleMode={styleMode} size={18} />
                    )}
                    <span className="truncate">{burst.senderName}</span>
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
