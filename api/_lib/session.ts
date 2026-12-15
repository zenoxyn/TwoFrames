import { randomInt } from 'node:crypto';
import type {
  BoothSession,
  ParticipantRole,
  StickerPlacement,
  StripSettings,
} from '../../src/shared/types.js';
import {
  FRAME_PATTERNS,
  FRAME_THEMES,
  PHOTO_FILTERS,
  STICKER_KINDS,
  STRIP_LAYOUTS,
} from '../../src/shared/types.js';
import { ApiError } from './errors.js';
import { getStore, type SessionDoc, type SessionMeta } from './store.js';

export const CONNECTED_WINDOW_MS = 10_000;
const REACTION_CAP = 20;
const REACTION_MAX_AGE_MS = 30_000;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_HTTPS_URL_LENGTH = 2048;
const SESSION_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SESSION_CODE_LENGTH = 8;
const PHOTO_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

const ALLOWED_LAYOUTS = new Set<string>(STRIP_LAYOUTS);
const ALLOWED_FILTERS = new Set<string>(PHOTO_FILTERS);
const ALLOWED_THEMES = new Set<string>(FRAME_THEMES);
const ALLOWED_PATTERNS = new Set<string>(FRAME_PATTERNS);
const ALLOWED_STICKER_KINDS = new Set<string>(STICKER_KINDS);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function isConnectedAt(meta: SessionMeta, role: ParticipantRole, now: number): boolean {
  const lastSeen = meta.lastSeen?.[role];
  return typeof lastSeen === 'number' && lastSeen > 0 && now - lastSeen <= CONNECTED_WINDOW_MS;
}

/** Recompute participant.connected flags from lastSeen stamps (at mutation time). */
export function refreshConnectedFlags(
  session: BoothSession,
  meta: SessionMeta,
  now: number
): void {
  (['A', 'B'] as const).forEach((role) => {
    const participant = session.participants?.[role];
    if (participant) {
      participant.connected = isConnectedAt(meta, role, now);
    }
  });
}

export function touchLastSeen(doc: SessionDoc, role: ParticipantRole, now: number): void {
  doc.meta.lastSeen[role] = now;
  refreshConnectedFlags(doc.session, doc.meta, now);
}

/**
 * Client view of a session: connected flags computed from meta.lastSeen,
 * other participant's participantId redacted. Secrets never leave the doc.
 */
export function buildView(
  doc: SessionDoc,
  viewerRole: ParticipantRole,
  now: number = Date.now()
): BoothSession {
  const view = clone(doc.session);
  refreshConnectedFlags(view, doc.meta, now);
  const otherRole: ParticipantRole = viewerRole === 'A' ? 'B' : 'A';
  const other = view.participants?.[otherRole];
  if (other && other.participantId) {
    view.participants[otherRole] = { ...other, participantId: '' };
  }
  return view;
}

export function pruneReactions(doc: SessionDoc, now: number): void {
  const cutoff = now - REACTION_MAX_AGE_MS;
  const fresh = doc.reactions.filter((reaction) => reaction.createdAt >= cutoff);
  doc.reactions = fresh.length > REACTION_CAP ? fresh.slice(fresh.length - REACTION_CAP) : fresh;
}

export function slotHasAnyHalfShot(session: BoothSession, role: ParticipantRole): boolean {
  if (!Array.isArray(session.frames)) return false;
  return session.frames.some((frame) =>
    role === 'A' ? Boolean(frame?.left) : Boolean(frame?.right)
  );
}

export function generateSessionCodeCandidate(): string {
  let code = '';
  for (let i = 0; i < SESSION_CODE_LENGTH; i++) {
    code += SESSION_CODE_ALPHABET[randomInt(SESSION_CODE_ALPHABET.length)];
  }
  return code;
}

export async function generateUniqueSessionCode(): Promise<string> {
  const store = getStore();
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = generateSessionCodeCandidate();
    if (!(await store.exists(code))) {
      return code;
    }
  }
  throw new ApiError(500, 'CODE_GENERATION_FAILED', 'Unable to create a session code. Please try again.');
}

export interface MutationContext {
  now: number;
  /** Set by a mutator to discard the draft without bumping rev (e.g. throttled reaction). */
  skipSave: boolean;
}

/**
 * Load -> refresh connected flags -> mutate -> prune reactions -> bump rev -> save,
 * all under the per-session lock. A throwing mutator discards the draft.
 */
export async function applyMutation<T>(
  code: string,
  mutator: (draft: SessionDoc, ctx: MutationContext) => T | Promise<T>
): Promise<{ doc: SessionDoc; result: T }> {
  const store = getStore();
  return store.withLock(code, async () => {
    const doc = await store.load(code);
    if (!doc) {
      throw new ApiError(404, 'NOT_FOUND', 'Session not found.');
    }
    const now = Date.now();
    refreshConnectedFlags(doc.session, doc.meta, now);
    const ctx: MutationContext = { now, skipSave: false };
    const result = await mutator(doc, ctx);
    if (ctx.skipSave) {
      return { doc, result };
    }
    pruneReactions(doc, now);
    doc.rev += 1;
    doc.session.updatedAt = now;
    await store.save(code, doc);
    return { doc, result };
  });
}

function decodedBase64Size(payload: string): number {
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.floor(payload.length / 4) * 3 - padding;
}

export interface ParsedPhotoDataUrl {
  contentType: string;
  buffer: Buffer;
  extension: string;
}

/** Strict data:image/(jpeg|png|webp);base64 validation with a 2MB decoded cap (rejects svg). */
export function parsePhotoDataUrl(value: unknown): ParsedPhotoDataUrl | null {
  if (typeof value !== 'string' || !value) return null;
  const match = PHOTO_DATA_URL_RE.exec(value);
  if (!match) return null;
  const payload = match[2];
  if (payload.length % 4 !== 0) return null;
  if (decodedBase64Size(payload) > MAX_PHOTO_BYTES) return null;
  const kind = match[1];
  return {
    contentType: `image/${kind}`,
    buffer: Buffer.from(payload, 'base64'),
    extension: kind === 'jpeg' ? 'jpg' : kind,
  };
}

export function isValidPhotoDataUrl(value: unknown): value is string {
  return parsePhotoDataUrl(value) !== null;
}

/** Photo URL accepted by frame:submit_half: an https URL (<=2048 chars) or a data URL fallback. */
export function isValidPhotoUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  if (value.startsWith('https://')) {
    if (value.length > MAX_HTTPS_URL_LENGTH) return false;
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }
  return isValidPhotoDataUrl(value);
}

/** Partial-merge strip settings with allowlists (ported from the previous WS server). */
export function cleanStripSettings(
  previous: StripSettings,
  incoming: Record<string, unknown>
): StripSettings {
  const cleanStickers: StickerPlacement[] =
    incoming.stickers === undefined
      ? previous.stickers
      : Array.isArray(incoming.stickers)
        ? incoming.stickers
            .slice(0, 30)
            .filter(
              (s: unknown) =>
                s !== null &&
                typeof s === 'object' &&
                typeof (s as { id?: unknown }).id === 'string' &&
                typeof (s as { kind?: unknown }).kind === 'string' &&
                ALLOWED_STICKER_KINDS.has((s as { kind: string }).kind) &&
                typeof (s as { x?: unknown }).x === 'number' &&
                typeof (s as { y?: unknown }).y === 'number'
            )
            .map((s: unknown) => {
              const sticker = s as {
                id: string;
                kind: string;
                x: number;
                y: number;
                scale?: unknown;
                rotation?: unknown;
              };
              return {
                id: sticker.id.slice(0, 64),
                kind: sticker.kind as StickerPlacement['kind'],
                x: Math.min(0.98, Math.max(0.02, Number(sticker.x))),
                y: Math.min(0.98, Math.max(0.02, Number(sticker.y))),
                scale: Math.min(1.8, Math.max(0.5, Number(sticker.scale) || 1)),
                rotation: Math.min(45, Math.max(-45, Number(sticker.rotation) || 0)),
              };
            })
        : previous.stickers;

  return {
    layout:
      typeof incoming.layout === 'string' && ALLOWED_LAYOUTS.has(incoming.layout)
        ? (incoming.layout as StripSettings['layout'])
        : previous.layout,
    filter:
      typeof incoming.filter === 'string' && ALLOWED_FILTERS.has(incoming.filter)
        ? (incoming.filter as StripSettings['filter'])
        : previous.filter,
    theme:
      typeof incoming.theme === 'string' && ALLOWED_THEMES.has(incoming.theme)
        ? (incoming.theme as StripSettings['theme'])
        : previous.theme,
    pattern:
      incoming.pattern === undefined
        ? previous.pattern
        : typeof incoming.pattern === 'string' && ALLOWED_PATTERNS.has(incoming.pattern)
          ? (incoming.pattern as NonNullable<StripSettings['pattern']>)
          : previous.pattern,
    headerTitle:
      incoming.headerTitle === undefined
        ? previous.headerTitle
        : typeof incoming.headerTitle === 'string'
          ? incoming.headerTitle.slice(0, 32)
          : previous.headerTitle,
    caption:
      incoming.caption === undefined
        ? previous.caption
        : typeof incoming.caption === 'string'
          ? incoming.caption.slice(0, 48)
          : previous.caption,
    showDateStamp:
      typeof incoming.showDateStamp === 'boolean' ? incoming.showDateStamp : previous.showDateStamp,
    showFrameLabels:
      typeof incoming.showFrameLabels === 'boolean'
        ? incoming.showFrameLabels
        : previous.showFrameLabels,
    stickers: cleanStickers,
  };
}
