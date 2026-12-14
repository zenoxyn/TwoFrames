import type {
  AvatarIconId,
  AvatarId,
  BoothSession,
  EmoteStyle,
  FrameCount,
  HalfShot,
  ParticipantRole,
  ReactionKind,
  SplitFrame,
  StripLayout,
  StripSettings,
  TurnOrderPreset,
} from '../shared/types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const AVATAR_OPTIONS: {
  id: AvatarId;
  label: string;
  bg: string;
  ring: string;
  accent: string;
}[] = [
  { id: 'rose', label: 'Cherry Pink', bg: '#FFC2D1', ring: '#FF8FAB', accent: '#4B3540' },
  { id: 'peach', label: 'Soft Peach', bg: '#FFD6B0', ring: '#F4B183', accent: '#4B3540' },
  { id: 'lavender', label: 'Lavender', bg: '#DCCBFF', ring: '#B79CED', accent: '#4B3540' },
  { id: 'butter', label: 'Soft Cream', bg: '#FFF1C9', ring: '#E8CC82', accent: '#4B3540' },
  { id: 'sage', label: 'Mint Leaf', bg: '#D8F0DF', ring: '#9BD2AC', accent: '#4B3540' },
  { id: 'sky', label: 'Cloud Blue', bg: '#D7ECFF', ring: '#98C4EC', accent: '#4B3540' },
];

export const AVATAR_ICONS: {
  id: AvatarIconId;
  label: string;
  symbol: string | null;
}[] = [
  { id: 'initial', label: 'Initial', symbol: null },
  { id: 'bunny', label: 'Bunny', symbol: '🐰' },
  { id: 'bear', label: 'Bear', symbol: '🧸' },
  { id: 'strawberry', label: 'Berry', symbol: '🍓' },
  { id: 'ribbon', label: 'Ribbon', symbol: '🎀' },
  { id: 'kitty', label: 'Kitty', symbol: '🐱' },
  { id: 'cloud', label: 'Cloud', symbol: '☁️' },
];

export const REACTION_OPTIONS: {
  kind: ReactionKind;
  emoji: string;
  label: string;
  bubbleBg: string;
  bubbleBorder: string;
}[] = [
  { kind: 'heart', emoji: '♡', label: 'Love', bubbleBg: '#FFE9EF', bubbleBorder: '#FF8FAB' },
  { kind: 'sparkle', emoji: '✨', label: 'Sparkle', bubbleBg: '#FFF4DA', bubbleBorder: '#F3C06B' },
  { kind: 'hug', emoji: '🫶', label: 'Hug', bubbleBg: '#F3ECFF', bubbleBorder: '#B79CED' },
  { kind: 'kiss', emoji: '😘', label: 'Kiss', bubbleBg: '#FFF0E2', bubbleBorder: '#F4B183' },
];

export function normalizeAvatarIcon(raw?: string): AvatarIconId {
  if (raw && AVATAR_ICONS.some((item) => item.id === raw)) {
    return raw as AvatarIconId;
  }
  return 'initial';
}

export function normalizeEmoteStyle(raw?: string): EmoteStyle {
  return raw === 'pixel' ? 'pixel' : 'kawaii';
}

export function normalizeReactionKind(raw?: string): ReactionKind {
  if (raw && REACTION_OPTIONS.some((item) => item.kind === raw)) {
    return raw as ReactionKind;
  }
  return 'heart';
}

export function formatStripHeaderTitle(
  headerTitle: string | undefined,
  nameA: string,
  nameB: string
): string {
  const cleaned = (headerTitle ?? '').trim().slice(0, 32);
  if (cleaned) return cleaned;
  return `${nameA} ♡ ${nameB}`;
}

export function generateSessionCode(existingCodes?: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
      code += CODE_ALPHABET[idx];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  return `TF${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

export function normalizeSessionCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function validateParticipantName(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return 'Please enter your name or nickname.';
  }
  if (trimmed.length < 2) {
    return 'Name should be at least 2 characters.';
  }
  if (trimmed.length > 24) {
    return 'Name must be 24 characters or fewer.';
  }
  return null;
}

export function buildLeadSequence(
  frameCount: FrameCount,
  preset: TurnOrderPreset,
  customSequence?: ParticipantRole[]
): ParticipantRole[] {
  if (preset === 'custom' && customSequence && customSequence.length > 0) {
    const result: ParticipantRole[] = [];
    for (let i = 0; i < frameCount; i++) {
      result.push(customSequence[i] === 'B' ? 'B' : 'A');
    }
    return result;
  }

  if (preset === 'b-first') {
    return Array.from({ length: frameCount }, () => 'B');
  }

  if (preset === 'alternating-lead') {
    return Array.from({ length: frameCount }, (_, i) => (i % 2 === 0 ? 'A' : 'B'));
  }

  // Default: User A (LEFT) shoots first, then User B (RIGHT)
  return Array.from({ length: frameCount }, () => 'A');
}

export function createEmptyFrames(leadSequence: ParticipantRole[]): SplitFrame[] {
  return leadSequence.map((firstTurn, idx) => ({
    frameIndex: idx,
    firstTurn,
    left: null,
    right: null,
    completed: false,
  }));
}

export function createDefaultStripSettings(frameCount: FrameCount): StripSettings {
  const defaultLayout: StripLayout = frameCount === 6 ? 'vertical-6' : 'classic-4';
  return {
    layout: defaultLayout,
    filter: 'original',
    theme: 'cream',
    pattern: 'solid',
    headerTitle: '',
    caption: 'Our little photo date ♡',
    showDateStamp: true,
    showFrameLabels: true,
    stickers: [],
  };
}

export function canStartSession(session: BoothSession): boolean {
  return Boolean(
    session.participants.A &&
      session.participants.B &&
      session.participants.A.connected &&
      session.participants.B.connected
  );
}

export interface ActiveCaptureState {
  frameIndex: number;
  role: ParticipantRole | null;
  side: 'left' | 'right' | null;
  isRetake: boolean;
  frameCompleted: boolean;
}

export function getActiveCaptureState(session: BoothSession): ActiveCaptureState | null {
  if (session.phase !== 'capturing') {
    return null;
  }

  if (
    session.retakeTarget &&
    session.retakeTarget.frameIndex >= 0 &&
    session.retakeTarget.frameIndex < session.frameCount
  ) {
    const { frameIndex, role } = session.retakeTarget;
    return {
      frameIndex,
      role,
      side: role === 'A' ? 'left' : 'right',
      isRetake: true,
      frameCompleted: false,
    };
  }

  const frame = session.frames[session.activeFrameIndex];
  if (!frame) return null;

  if (frame.completed) {
    return {
      frameIndex: frame.frameIndex,
      role: null,
      side: null,
      isRetake: false,
      frameCompleted: true,
    };
  }

  if (!frame.left && !frame.right) {
    return {
      frameIndex: frame.frameIndex,
      role: frame.firstTurn,
      side: frame.firstTurn === 'A' ? 'left' : 'right',
      isRetake: false,
      frameCompleted: false,
    };
  }

  if (!frame.left) {
    return {
      frameIndex: frame.frameIndex,
      role: 'A',
      side: 'left',
      isRetake: false,
      frameCompleted: false,
    };
  }

  return {
    frameIndex: frame.frameIndex,
    role: 'B',
    side: 'right',
    isRetake: false,
    frameCompleted: false,
  };
}

export function getCompletedFrameCount(session: BoothSession): number {
  return session.frames.filter((f) => f.completed).length;
}

export function areAllFramesCompleted(session: BoothSession): boolean {
  return session.frames.length === session.frameCount && session.frames.every((f) => f.completed);
}

export function applyHalfShotCapture(
  session: BoothSession,
  frameIndex: number,
  role: ParticipantRole,
  imageDataUrl: string,
  timestamp: number
): BoothSession {
  if (frameIndex < 0 || frameIndex >= session.frameCount) {
    throw new Error(`Invalid frame index: ${frameIndex}`);
  }

  const active = getActiveCaptureState(session);
  if (!active || active.frameIndex !== frameIndex || active.role !== role) {
    throw new Error(`It is not Partner ${role}'s turn for Frame ${frameIndex + 1}.`);
  }

  const participant = session.participants[role];
  if (!participant) {
    throw new Error(`Participant ${role} not found in session.`);
  }

  const targetFrame = session.frames[frameIndex];
  const halfShot: HalfShot = {
    role,
    authorName: participant.name,
    imageDataUrl,
    capturedAt: timestamp,
  };

  const nextLeft = role === 'A' ? halfShot : targetFrame.left;
  const nextRight = role === 'B' ? halfShot : targetFrame.right;
  const completed = Boolean(nextLeft && nextRight);

  const nextFrames = session.frames.map((frame, idx) =>
    idx === frameIndex
      ? {
          ...frame,
          left: nextLeft,
          right: nextRight,
          completed,
        }
      : frame
  );

  return {
    ...session,
    frames: nextFrames,
    activeFrameIndex: frameIndex,
    retakeTarget: null,
    phase: 'capturing',
    updatedAt: timestamp,
  };
}

export function advanceFromCompletedFrame(
  session: BoothSession,
  timestamp: number = Date.now()
): BoothSession {
  const current = session.frames[session.activeFrameIndex];
  if (!current || !current.completed) {
    throw new Error('Both left and right photos are required before continuing.');
  }

  const nextUncompletedIndex = session.frames.findIndex((f) => !f.completed);
  if (nextUncompletedIndex === -1) {
    return {
      ...session,
      phase: 'studio',
      retakeTarget: null,
      updatedAt: timestamp,
    };
  }

  return {
    ...session,
    activeFrameIndex: nextUncompletedIndex,
    retakeTarget: null,
    phase: 'capturing',
    updatedAt: timestamp,
  };
}

export function updateSessionConfig(
  session: BoothSession,
  frameCount: FrameCount,
  preset: TurnOrderPreset,
  customSequence?: ParticipantRole[],
  timestamp: number = Date.now()
): BoothSession {
  const leadSequence = buildLeadSequence(frameCount, preset, customSequence);
  const frames = createEmptyFrames(leadSequence);
  const nextLayout: StripLayout =
    frameCount === 6 && session.stripSettings.layout === 'classic-4'
      ? 'vertical-6'
      : frameCount === 4 && session.stripSettings.layout === 'vertical-6'
        ? 'classic-4'
        : session.stripSettings.layout;

  return {
    ...session,
    frameCount,
    turnOrderPreset: preset,
    leadSequence,
    activeFrameIndex: 0,
    retakeTarget: null,
    frames,
    stripSettings: {
      ...session.stripSettings,
      layout: nextLayout,
    },
    updatedAt: timestamp,
  };
}

export function formatShortTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateStamp(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}.${month}.${day}`;
}
