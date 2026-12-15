import type { VercelRequest, VercelResponse } from '@vercel/node';
import type {
  FrameCount,
  Participant,
  ParticipantRole,
  ReactionBurst,
  TurnOrderPreset,
} from '../../src/shared/types.js';
import { PARTICIPANT_ACTIVITIES, TURN_ORDER_PRESETS } from '../../src/shared/types.js';
import {
  advanceFromCompletedFrame,
  applyHalfShotCapture,
  areAllFramesCompleted,
  canStartSession,
  normalizeAvatar,
  normalizeAvatarIcon,
  normalizeEmoteStyle,
  normalizeReactionKind,
  normalizeSessionCode,
  updateSessionConfig,
  validateParticipantId,
  validateParticipantName,
} from '../../src/utils/sessionLogic.js';
import { generateToken, hashToken, roleFromToken } from '../_lib/auth.js';
import { ApiError } from '../_lib/errors.js';
import {
  getBearerToken,
  getClientIp,
  getJsonBody,
  getQueryValue,
  handleError,
  methodNotAllowed,
} from '../_lib/http.js';
import {
  applyMutation,
  buildView,
  cleanStripSettings,
  isConnectedAt,
  isValidPhotoUrl,
  slotHasAnyHalfShot,
  touchLastSeen,
} from '../_lib/session.js';
import { getStore } from '../_lib/store.js';

const REACTION_MIN_INTERVAL_MS = 300;
const PUBLIC_RATE_LIMIT = 30;

function unauthorized(): ApiError {
  return new ApiError(401, 'UNAUTHORIZED', 'You are not a participant in this session.');
}

async function handlePublicInfo(req: VercelRequest, res: VercelResponse): Promise<void> {
  const ip = getClientIp(req);
  const count = await getStore().incrWindow(`tf:ratelimit:${ip}`, 60);
  if (count > PUBLIC_RATE_LIMIT) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.');
  }
  const code = normalizeSessionCode(getQueryValue(req, 'code') ?? '');
  const doc = code ? await getStore().load(code) : null;
  if (!doc) {
    res.status(404).json({
      exists: false,
      error: { code: 'NOT_FOUND', message: 'Session not found. Check your code and try again.' },
    });
    return;
  }
  const now = Date.now();
  const { participants, phase } = doc.session;
  const isFull = Boolean(
    participants.A &&
      participants.B &&
      isConnectedAt(doc.meta, 'A', now) &&
      isConnectedAt(doc.meta, 'B', now)
  );
  res.status(200).json({
    exists: true,
    isFull,
    hostName: participants.A?.name ?? 'Partner A',
    phase,
  });
}

interface JoinResult {
  role: ParticipantRole;
  token: string;
}

async function handleJoin(
  res: VercelResponse,
  code: string,
  body: Record<string, unknown>
): Promise<void> {
  const nameErr = validateParticipantName(body.name);
  if (nameErr) throw new ApiError(400, 'INVALID_NAME', nameErr);
  const idErr = validateParticipantId(body.participantId);
  if (idErr) throw new ApiError(400, 'INVALID_ID', idErr);

  const name = (body.name as string).trim();
  const participantId = body.participantId as string;
  const avatar = normalizeAvatar(body.avatar);
  const avatarIcon = normalizeAvatarIcon(body.avatarIcon);
  const emoteStyle = normalizeEmoteStyle(body.emoteStyle);

  const { doc, result } = await applyMutation<JoinResult>(code, (draft, ctx) => {
    // applyMutation already refreshed connected flags before this runs.
    const participants = draft.session.participants;
    const now = ctx.now;

    const makeParticipant = (role: ParticipantRole): Participant => ({
      role,
      participantId,
      name,
      avatar,
      avatarIcon,
      emoteStyle,
      connected: true,
      activity: 'ready',
      joinedAt: now,
    });

    let role: ParticipantRole;
    if (participants.A?.participantId === participantId) {
      role = 'A';
      participants.A = {
        ...participants.A,
        name,
        avatar,
        avatarIcon,
        emoteStyle,
        connected: true,
        activity: 'ready',
      };
    } else if (participants.B?.participantId === participantId) {
      role = 'B';
      participants.B = {
        ...participants.B,
        name,
        avatar,
        avatarIcon,
        emoteStyle,
        connected: true,
        activity: 'ready',
      };
    } else if (!participants.B) {
      role = 'B';
      participants.B = makeParticipant('B');
    } else if (
      !participants.B.connected &&
      draft.session.phase === 'waiting' &&
      !slotHasAnyHalfShot(draft.session, 'B')
    ) {
      // Slot takeover: disconnected B, waiting room only, and B has no half-shot yet.
      role = 'B';
      participants.B = makeParticipant('B');
    } else if (!participants.A) {
      role = 'A';
      participants.A = makeParticipant('A');
    } else if (
      !participants.A.connected &&
      draft.session.phase === 'waiting' &&
      !slotHasAnyHalfShot(draft.session, 'A')
    ) {
      role = 'A';
      participants.A = makeParticipant('A');
    } else {
      throw new ApiError(409, 'SESSION_FULL', 'This photobooth session already has two connected people.');
    }

    // A fresh token replaces any previous hash for this role (old token dies here).
    const token = generateToken();
    draft.secrets[role] = hashToken(token);
    draft.meta.lastSeen[role] = now;
    draft.session.updatedAt = now;
    return { role, token };
  });

  res.status(200).json({
    role: result.role,
    token: result.token,
    session: buildView(doc, result.role),
    rev: doc.rev,
  });
}

interface ActionResult {
  role: ParticipantRole;
  reaction?: ReactionBurst;
}

async function handleAction(
  req: VercelRequest,
  res: VercelResponse,
  code: string,
  body: Record<string, unknown>
): Promise<void> {
  const token = getBearerToken(req);
  if (!token) throw unauthorized();
  const type = typeof body.type === 'string' ? body.type : '';

  const { doc, result } = await applyMutation<ActionResult>(code, (draft, ctx) => {
    const role = roleFromToken(draft.secrets, token);
    if (!role) throw unauthorized();
    if (!draft.session.participants[role]) throw unauthorized();

    const now = ctx.now;
    let reaction: ReactionBurst | undefined;

    switch (type) {
      case 'session:update_config': {
        touchLastSeen(draft, role, now);
        if (draft.session.phase !== 'waiting') {
          throw new ApiError(400, 'INVALID_PHASE', 'Configuration can only be changed in the waiting room.');
        }
        const frameCount = body.frameCount;
        const preset = body.turnOrderPreset;
        const leadSequence = body.leadSequence;
        if (frameCount !== 4 && frameCount !== 6) {
          throw new ApiError(400, 'INVALID_CONFIG', 'Frame count must be 4 or 6.');
        }
        if (!(TURN_ORDER_PRESETS as readonly unknown[]).includes(preset)) {
          throw new ApiError(400, 'INVALID_CONFIG', 'Invalid turn order preset.');
        }
        if (
          leadSequence !== undefined &&
          (!Array.isArray(leadSequence) ||
            leadSequence.length !== frameCount ||
            leadSequence.some((value) => value !== 'A' && value !== 'B'))
        ) {
          throw new ApiError(
            400,
            'INVALID_CONFIG',
            "Lead sequence must be an array of 'A'/'B' values matching the frame count."
          );
        }
        try {
          draft.session = updateSessionConfig(
            draft.session,
            frameCount as FrameCount,
            preset as TurnOrderPreset,
            leadSequence as ParticipantRole[] | undefined,
            now
          );
        } catch (err) {
          throw new ApiError(
            400,
            'INVALID_CONFIG',
            err instanceof Error ? err.message : 'Invalid session configuration.'
          );
        }
        break;
      }

      case 'session:start': {
        touchLastSeen(draft, role, now);
        if (draft.session.phase !== 'waiting') {
          throw new ApiError(400, 'INVALID_PHASE', 'This session can only be started from the waiting room.');
        }
        if (!canStartSession(draft.session)) {
          throw new ApiError(400, 'WAITING_FOR_PARTNER', 'Wait until both partners are connected before starting.');
        }
        draft.session.phase = 'capturing';
        draft.session.activeFrameIndex = 0;
        draft.session.retakeTarget = null;
        draft.session.updatedAt = now;
        break;
      }

      case 'participant:activity': {
        if (!(PARTICIPANT_ACTIVITIES as readonly unknown[]).includes(body.activity)) {
          throw new ApiError(400, 'INVALID_ACTIVITY', 'Invalid participant activity.');
        }
        touchLastSeen(draft, role, now);
        const participant = draft.session.participants[role];
        if (participant) {
          draft.session.participants[role] = {
            ...participant,
            activity: body.activity as Participant['activity'],
          };
        }
        draft.session.updatedAt = now;
        break;
      }

      case 'reaction:send': {
        const lastAt = draft.meta.lastReactionAt?.[role] ?? 0;
        if (now - lastAt < REACTION_MIN_INTERVAL_MS) {
          ctx.skipSave = true;
          break;
        }
        touchLastSeen(draft, role, now);
        const sender = draft.session.participants[role];
        if (!sender) {
          ctx.skipSave = true;
          break;
        }
        draft.meta.lastReactionAt[role] = now;
        reaction = {
          id: `rx-${now}-${Math.random().toString(36).slice(2, 7)}`,
          senderRole: role,
          senderName: sender.name,
          senderAvatar: sender.avatar,
          senderIcon: normalizeAvatarIcon(sender.avatarIcon),
          senderEmoteStyle: normalizeEmoteStyle(sender.emoteStyle),
          kind: normalizeReactionKind(body.kind),
          createdAt: now,
        };
        draft.reactions.push(reaction);
        break;
      }

      case 'frame:submit_half': {
        touchLastSeen(draft, role, now);
        if (draft.session.phase !== 'capturing') {
          throw new ApiError(400, 'INVALID_PHASE', 'Photos can only be captured during the photo session.');
        }
        const frameIndex = body.frameIndex;
        const imageUrl = body.imageUrl;
        if (
          typeof frameIndex !== 'number' ||
          !Number.isInteger(frameIndex) ||
          !isValidPhotoUrl(imageUrl)
        ) {
          throw new ApiError(400, 'CAPTURE_REJECTED', 'Invalid or oversized captured photo.');
        }
        try {
          const updated = applyHalfShotCapture(draft.session, frameIndex, role, imageUrl, now);
          if (updated.participants[role]) {
            updated.participants[role] = {
              ...updated.participants[role]!,
              activity: 'ready',
            };
          }
          draft.session = updated;
        } catch (err) {
          throw new ApiError(
            400,
            'CAPTURE_REJECTED',
            err instanceof Error ? err.message : 'Unable to save captured photo.'
          );
        }
        break;
      }

      case 'frame:advance': {
        touchLastSeen(draft, role, now);
        if (draft.session.phase !== 'capturing') {
          throw new ApiError(400, 'INVALID_PHASE', 'Frames can only be advanced during the photo session.');
        }
        if (draft.session.retakeTarget) {
          throw new ApiError(400, 'ADVANCE_REJECTED', 'Complete the pending retake before continuing.');
        }
        try {
          draft.session = advanceFromCompletedFrame(draft.session, now);
        } catch (err) {
          throw new ApiError(
            400,
            'ADVANCE_REJECTED',
            err instanceof Error ? err.message : 'Complete both sides before continuing.'
          );
        }
        break;
      }

      case 'frame:request_retake': {
        touchLastSeen(draft, role, now);
        const frameIndex = body.frameIndex;
        if (
          typeof frameIndex !== 'number' ||
          !Number.isInteger(frameIndex) ||
          frameIndex < 0 ||
          frameIndex >= draft.session.frameCount
        ) {
          throw new ApiError(400, 'INVALID_SLOT', 'Invalid photo frame index.');
        }
        if (draft.session.retakeTarget) {
          throw new ApiError(400, 'RETAKE_PENDING', 'A retake is already in progress.');
        }
        const target = draft.session.frames[frameIndex];
        const hasOwnHalf = role === 'A' ? Boolean(target?.left) : Boolean(target?.right);
        if (!hasOwnHalf) {
          throw new ApiError(400, 'NO_SHOT', 'You have not captured your side of this frame yet.');
        }
        if (!target?.completed && draft.session.phase !== 'studio') {
          throw new ApiError(400, 'INVALID_PHASE', 'Only a completed frame can be retaken.');
        }
        draft.session.phase = 'capturing';
        draft.session.activeFrameIndex = frameIndex;
        draft.session.retakeTarget = { frameIndex, role };
        draft.session.updatedAt = now;
        break;
      }

      case 'strip:update_settings': {
        touchLastSeen(draft, role, now);
        if (draft.session.phase !== 'studio') {
          throw new ApiError(400, 'INVALID_PHASE', 'Strip settings can only be changed in the studio.');
        }
        const incoming = body.stripSettings;
        if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
          throw new ApiError(400, 'INVALID_STRIP_SETTINGS', 'Invalid strip settings.');
        }
        draft.session.stripSettings = cleanStripSettings(
          draft.session.stripSettings,
          incoming as Record<string, unknown>
        );
        draft.session.updatedAt = now;
        break;
      }

      case 'session:back_to_studio': {
        touchLastSeen(draft, role, now);
        if (!areAllFramesCompleted(draft.session)) {
          throw new ApiError(400, 'INCOMPLETE_FRAMES', 'Both sides of every frame must be captured first.');
        }
        draft.session.phase = 'studio';
        draft.session.retakeTarget = null;
        draft.session.updatedAt = now;
        break;
      }

      case 'session:leave': {
        draft.meta.lastSeen[role] = 0;
        const participant = draft.session.participants[role];
        if (participant) {
          draft.session.participants[role] = {
            ...participant,
            connected: false,
            activity: 'idle',
          };
        }
        draft.session.updatedAt = now;
        break;
      }

      default:
        throw new ApiError(400, 'BAD_MESSAGE', 'Unknown action type.');
    }

    return { role, reaction };
  });

  const payload: Record<string, unknown> = {
    ok: true,
    rev: doc.rev,
    session: buildView(doc, result.role),
  };
  if (result.reaction) {
    payload.reaction = result.reaction;
  }
  res.status(200).json(payload);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    if (req.method === 'GET') {
      await handlePublicInfo(req, res);
      return;
    }
    if (req.method !== 'POST') {
      methodNotAllowed(res);
      return;
    }
    const code = normalizeSessionCode(getQueryValue(req, 'code') ?? '');
    if (!code) {
      throw new ApiError(404, 'NOT_FOUND', 'Session not found.');
    }
    const body = await getJsonBody(req);
    if (body.intent === 'join') {
      await handleJoin(res, code, body);
      return;
    }
    if (body.intent === 'action') {
      await handleAction(req, res, code, body);
      return;
    }
    throw new ApiError(400, 'BAD_REQUEST', 'Invalid request intent.');
  } catch (err) {
    handleError(res, err);
  }
}
