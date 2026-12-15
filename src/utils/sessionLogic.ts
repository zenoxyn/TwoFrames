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
} from '../shared/types.js';
import { AVATAR_IDS, FRAME_COUNTS, TURN_ORDER_PRESETS } from '../shared/types.js';

// 8-character codes from an unambiguous alphabet (no I, O, 0, or 1).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SESSION_CODE_LENGTH = 8;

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

function isValidFrameCount(value: unknown): value is FrameCount {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    (FRAME_COUNTS as readonly number[]).includes(value)
  );
}

function secureRandomIndex(maxExclusive: number): number {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto;
  if (!cryptoObj?.getRandomValues) {
    throw new Error('Secure random source is unavailable; cannot generate a session code.');
  }
  // Rejection sampling avoids modulo bias.
  const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  for (;;) {
    cryptoObj.getRandomValues(buf);
    const value = buf[0];
    if (value < limit) {
      return value % maxExclusive;
    }
  }
}

export function normalizeAvatar(raw?: unknown): AvatarId {
  if (typeof raw === 'string' && (AVATAR_IDS as readonly string[]).includes(raw)) {
    return raw as AvatarId;
  }
  return 'rose';
}

export function normalizeAvatarIcon(raw?: unknown): AvatarIconId {
  if (typeof raw === 'string' && AVATAR_ICONS.some((item) => item.id === raw)) {
    return raw as AvatarIconId;
  }
  return 'initial';
}

export function normalizeEmoteStyle(raw?: unknown): EmoteStyle {
  return raw === 'pixel' ? 'pixel' : 'kawaii';
}

export function normalizeReactionKind(raw?: unknown): ReactionKind {
  if (typeof raw === 'string' && REACTION_OPTIONS.some((item) => item.kind === raw)) {
    return raw as ReactionKind;
  }
  return 'heart';
}

export function formatStripHeaderTitle(
  headerTitle: unknown,
  nameA: unknown,
  nameB: unknown
): string {
  const cleaned = (typeof headerTitle === 'string' ? headerTitle : '').trim().slice(0, 32);
  if (cleaned) return cleaned;
  const a = typeof nameA === 'string' ? nameA : '';
  const b = typeof nameB === 'string' ? nameB : '';
  return `${a} ♡ ${b}`;
}

export function generateSessionCode(existingCodes?: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < SESSION_CODE_LENGTH; i++) {
      const idx = secureRandomIndex(CODE_ALPHABET.length);
      code += CODE_ALPHABET[idx];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  throw new Error('Unable to generate a unique session code. Please try again.');
}

export function normalizeSessionCode(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, SESSION_CODE_LENGTH);
}

export function validateParticipantName(rawName: unknown): string | null {
  if (typeof rawName !== 'string') {
    return 'Please enter your name or nickname.';
  }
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

export function validateParticipantId(raw: unknown): string | null {
  if (
    typeof raw !== 'string' ||
    raw.length === 0 ||
    raw.length > 128 ||
    /\s/.test(raw) ||
    /[\u0000-\u001F\u007F-\u009F]/.test(raw)
  ) {
    return 'Invalid participant ID.';
  }
  return null;
}

export function buildLeadSequence(
  frameCount: FrameCount,
  preset: TurnOrderPreset,
  customSequence?: ParticipantRole[]
): ParticipantRole[] {
  if (!isValidFrameCount(frameCount)) {
    throw new Error(`Invalid frame count: ${String(frameCount)}. Must be 4 or 6.`);
  }
  if (!(TURN_ORDER_PRESETS as readonly string[]).includes(preset as string)) {
    throw new Error(`Invalid turn order preset: ${String(preset)}.`);
  }

  if (preset === 'custom' && customSequence !== undefined && customSequence !== null) {
    if (
      !Array.isArray(customSequence) ||
      customSequence.length !== frameCount ||
      customSequence.some((value) => value !== 'A' && value !== 'B')
    ) {
      throw new Error(
        `Invalid lead sequence: expected an array of 'A'/'B' values of length ${frameCount}.`
      );
    }
    return [...customSequence];
  }

  if (preset === 'b-first') {
    return Array.from({ length: frameCount }, () => 'B' as ParticipantRole);
  }

  if (preset === 'alternating-lead') {
    return Array.from({ length: frameCount }, (_, i) => (i % 2 === 0 ? 'A' : 'B') as ParticipantRole);
  }

  // Default: User A (LEFT) shoots first, then User B (RIGHT)
  return Array.from({ length: frameCount }, () => 'A' as ParticipantRole);
}

export function createEmptyFrames(leadSequence: ParticipantRole[]): SplitFrame[] {
  if (!Array.isArray(leadSequence)) {
    throw new Error("Invalid lead sequence: expected an array of 'A'/'B' values.");
  }
  return leadSequence.map((firstTurn, idx) => ({
    frameIndex: idx,
    firstTurn: firstTurn === 'B' ? 'B' : 'A',
    left: null,
    right: null,
    completed: false,
  }));
}

export function createDefaultStripSettings(frameCount: FrameCount): StripSettings {
  if (!isValidFrameCount(frameCount)) {
    throw new Error(`Invalid frame count: ${String(frameCount)}. Must be 4 or 6.`);
  }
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
  return Boolean(session?.participants?.A?.connected && session?.participants?.B?.connected);
}

export interface ActiveCaptureState {
  frameIndex: number;
  role: ParticipantRole | null;
  side: 'left' | 'right' | null;
  isRetake: boolean;
  frameCompleted: boolean;
}

export function getActiveCaptureState(session: BoothSession): ActiveCaptureState | null {
  if (!session || session.phase !== 'capturing') {
    return null;
  }

  if (session.retakeTarget) {
    const { frameIndex, role } = session.retakeTarget;
    const frames = Array.isArray(session.frames) ? session.frames : [];
    const frame = Number.isInteger(frameIndex) ? frames[frameIndex] : undefined;
    const validRole = role === 'A' || role === 'B';
    const halfExists =
      frame && validRole ? (role === 'A' ? Boolean(frame.left) : Boolean(frame.right)) : false;
    if (!frame || !validRole || !halfExists) {
      // Invalid/out-of-bounds retake target: expose no active capture instead of throwing.
      return null;
    }
    return {
      frameIndex,
      role,
      side: role === 'A' ? 'left' : 'right',
      isRetake: true,
      frameCompleted: false,
    };
  }

  const frames = Array.isArray(session.frames) ? session.frames : [];
  const frame = Number.isInteger(session.activeFrameIndex)
    ? frames[session.activeFrameIndex]
    : undefined;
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
  if (!session || !Array.isArray(session.frames)) return 0;
  return session.frames.filter((f) => f.completed).length;
}

export function areAllFramesCompleted(session: BoothSession): boolean {
  if (!session || !Array.isArray(session.frames)) return false;
  return session.frames.length === session.frameCount && session.frames.every((f) => f.completed);
}

export function applyHalfShotCapture(
  session: BoothSession,
  frameIndex: number,
  role: ParticipantRole,
  imageUrl: string,
  timestamp: number
): BoothSession {
  if (!session || typeof session !== 'object') {
    throw new Error('Invalid session: session data is unavailable.');
  }
  if (
    typeof frameIndex !== 'number' ||
    !Number.isInteger(frameIndex) ||
    frameIndex < 0 ||
    frameIndex >= session.frameCount
  ) {
    throw new Error(`Invalid frame index: ${String(frameIndex)}`);
  }
  if (role !== 'A' && role !== 'B') {
    throw new Error(`Invalid participant role: ${String(role)}.`);
  }
  if (typeof imageUrl !== 'string' || !imageUrl) {
    throw new Error('A captured photo is required to save this side of the frame.');
  }
  if (!Array.isArray(session.frames)) {
    throw new Error('Session frames are unavailable; this photo cannot be saved.');
  }
  const targetFrameExists = session.frames[frameIndex];
  if (!targetFrameExists) {
    throw new Error(`Frame ${frameIndex + 1} does not exist in this session.`);
  }

  if (session.retakeTarget) {
    const retake = session.retakeTarget;
    const retakeFrame = Number.isInteger(retake.frameIndex)
      ? session.frames[retake.frameIndex]
      : undefined;
    const retakeRoleValid = retake.role === 'A' || retake.role === 'B';
    const retakeHalfExists =
      retakeFrame && retakeRoleValid
        ? retake.role === 'A'
          ? Boolean(retakeFrame.left)
          : Boolean(retakeFrame.right)
        : false;
    if (!retakeFrame || !retakeRoleValid || !retakeHalfExists) {
      throw new Error(
        `Invalid retake target for frame ${Number.isInteger(retake.frameIndex) ? retake.frameIndex + 1 : String(retake.frameIndex)}.`
      );
    }
  }

  const active = getActiveCaptureState(session);
  if (!active || active.frameIndex !== frameIndex || active.role !== role) {
    throw new Error(`It is not Partner ${role}'s turn for Frame ${frameIndex + 1}.`);
  }

  const participant = session.participants?.[role];
  if (!participant) {
    throw new Error(`Participant ${role} not found in session.`);
  }

  const targetFrame = session.frames[frameIndex];
  const halfShot: HalfShot = {
    role,
    authorName: participant.name,
    imageUrl,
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
  if (!session || !Array.isArray(session.frames)) {
    throw new Error('Both left and right photos are required before continuing.');
  }
  if (session.retakeTarget) {
    throw new Error('Complete the pending retake before continuing.');
  }
  const current = Number.isInteger(session.activeFrameIndex)
    ? session.frames[session.activeFrameIndex]
    : undefined;
  if (!current || !current.completed) {
    throw new Error('Both left and right photos are required before continuing.');
  }

  // Consistent with areAllFramesCompleted: only enter the studio when every
  // frame in the session (length === frameCount) is completed.
  if (areAllFramesCompleted(session)) {
    return {
      ...session,
      phase: 'studio',
      retakeTarget: null,
      updatedAt: timestamp,
    };
  }

  const nextUncompletedIndex = session.frames.findIndex((f) => !f.completed);
  if (nextUncompletedIndex === -1) {
    throw new Error(
      'All listed frames are completed but the session frame count does not match; cannot advance.'
    );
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
  if (!session || typeof session !== 'object') {
    throw new Error('Invalid session: session data is unavailable.');
  }
  // buildLeadSequence validates frameCount, preset, and any custom sequence.
  const leadSequence = buildLeadSequence(frameCount, preset, customSequence);
  const frames = createEmptyFrames(leadSequence);
  const currentLayout = session.stripSettings?.layout;
  const nextLayout: StripLayout =
    frameCount === 6 && currentLayout === 'classic-4'
      ? 'vertical-6'
      : frameCount === 4 && currentLayout === 'vertical-6'
        ? 'classic-4'
        : (currentLayout ?? createDefaultStripSettings(frameCount).layout);

  return {
    ...session,
    frameCount,
    turnOrderPreset: preset,
    leadSequence,
    activeFrameIndex: 0,
    retakeTarget: null,
    frames,
    stripSettings: {
      ...createDefaultStripSettings(frameCount),
      ...session.stripSettings,
      layout: nextLayout,
    },
    updatedAt: timestamp,
  };
}

export function formatShortTime(timestamp: number): string {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return '';
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateStamp(timestamp: number): string {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return '';
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}.${month}.${day}`;
}
