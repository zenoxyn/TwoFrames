import type { ReactionKind } from '../shared/types';

const MUTE_STORAGE_KEY = 'twoframes_sound_muted';

let sharedAudioCtx: AudioContext | null = null;
let cachedMuted: boolean | null = null;
let unlockListenersInstalled = false;

function readInitialMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  try {
    cachedMuted = window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    cachedMuted = false;
  }
  return cachedMuted;
}

export function isSoundMuted(): boolean {
  return readInitialMuted();
}

export function setSoundMuted(muted: boolean): void {
  cachedMuted = muted;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (readInitialMuted()) return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/** Create (if needed) and await-resume the shared context before scheduling sounds. */
async function ensureResumedAudioContext(): Promise<AudioContext | null> {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return null;
    }
  }
  return ctx.state === 'closed' ? null : ctx;
}

export function unlockBoothAudio(): void {
  void ensureResumedAudioContext();
}

function handleAudioUnlockHint(): void {
  void ensureResumedAudioContext();
}

/**
 * One-time pointerdown/keydown unlock registration. Browsers only allow
 * AudioContext.resume() from a user gesture, so wiring this once on mount
 * means the first tap/keypress primes audio for later autoplay-ish sounds.
 * Safe to call repeatedly — listeners are installed at most once.
 */
export function installAudioUnlockListeners(): void {
  if (unlockListenersInstalled || typeof window === 'undefined') return;
  unlockListenersInstalled = true;
  window.addEventListener('pointerdown', handleAudioUnlockHint, { once: true });
  window.addEventListener('keydown', handleAudioUnlockHint, { once: true });
}

export const registerAudioUnlockListeners = installAudioUnlockListeners;

export function playCountdownBeep(step: number): void {
  void (async () => {
    const ctx = await ensureResumedAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const freq = step === 1 ? 880 : step === 2 ? 740 : 620;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {
      // ignore audio failure
    }
  })();
}

export function playShutterSound(): void {
  void (async () => {
    const ctx = await ensureResumedAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // 1. Crisp mechanical shutter click
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(920, now);
      clickOsc.frequency.exponentialRampToValueAtTime(140, now + 0.06);
      clickGain.gain.setValueAtTime(0.14, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      clickOsc.connect(clickGain);
      clickGain.connect(ctx.destination);
      clickOsc.start(now);
      clickOsc.stop(now + 0.08);

      // 2. Soft filtered burst for authentic camera snap texture
      const bufferSize = Math.floor(ctx.sampleRate * 0.045);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, now);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.09, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);

      // 3. Cute warm two-note confirmation sparkle right after click
      const chimeOsc = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chimeOsc.type = 'sine';
      chimeOsc.frequency.setValueAtTime(784, now + 0.055);
      chimeOsc.frequency.setValueAtTime(1046.5, now + 0.11);
      chimeGain.gain.setValueAtTime(0.001, now + 0.055);
      chimeGain.gain.linearRampToValueAtTime(0.06, now + 0.07);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      chimeOsc.connect(chimeGain);
      chimeGain.connect(ctx.destination);
      chimeOsc.start(now + 0.055);
      chimeOsc.stop(now + 0.25);
    } catch {
      // ignore audio failure
    }
  })();
}

export function playReactionPop(kind: ReactionKind = 'heart'): void {
  void (async () => {
    const ctx = await ensureResumedAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const baseFreq =
        kind === 'sparkle' ? 720 : kind === 'hug' ? 540 : kind === 'kiss' ? 660 : 580;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // ignore audio failure
    }
  })();
}

export function playPrintRevealChime(): void {
  void (async () => {
    const ctx = await ensureResumedAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.065, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.27);
      });
    } catch {
      // ignore audio failure
    }
  })();
}

export function playUnmuteConfirm(): void {
  void (async () => {
    const ctx = await ensureResumedAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // ignore audio failure
    }
  })();
}
