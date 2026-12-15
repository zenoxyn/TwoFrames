import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { BoothSession, Participant } from '../src/shared/types.js';
import {
  buildLeadSequence,
  createDefaultStripSettings,
  createEmptyFrames,
  normalizeAvatar,
  normalizeAvatarIcon,
  normalizeEmoteStyle,
  validateParticipantId,
  validateParticipantName,
} from '../src/utils/sessionLogic.js';
import { generateToken, hashToken } from './_lib/auth.js';
import { ApiError } from './_lib/errors.js';
import { getJsonBody, handleError, methodNotAllowed } from './_lib/http.js';
import { buildView, generateUniqueSessionCode } from './_lib/session.js';
import { getStore, type SessionDoc } from './_lib/store.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    if (req.method !== 'POST') {
      methodNotAllowed(res);
      return;
    }
    const body = await getJsonBody(req);
    const nameErr = validateParticipantName(body.name);
    if (nameErr) throw new ApiError(400, 'INVALID_NAME', nameErr);
    const idErr = validateParticipantId(body.participantId);
    if (idErr) throw new ApiError(400, 'INVALID_ID', idErr);

    const name = (body.name as string).trim();
    const participantId = body.participantId as string;
    const avatar = normalizeAvatar(body.avatar);
    const avatarIcon = normalizeAvatarIcon(body.avatarIcon);
    const emoteStyle = normalizeEmoteStyle(body.emoteStyle);

    const store = getStore();
    const token = generateToken();
    let savedDoc: SessionDoc | null = null;
    let savedCode = '';

    for (let attempt = 0; attempt < 100 && !savedDoc; attempt++) {
      const code = await generateUniqueSessionCode();
      const now = Date.now();
      const participantA: Participant = {
        role: 'A',
        participantId,
        name,
        avatar,
        avatarIcon,
        emoteStyle,
        connected: true,
        activity: 'ready',
        joinedAt: now,
      };
      const leadSequence = buildLeadSequence(4, 'a-first');
      const session: BoothSession = {
        code,
        phase: 'waiting',
        frameCount: 4,
        turnOrderPreset: 'a-first',
        leadSequence,
        activeFrameIndex: 0,
        retakeTarget: null,
        participants: { A: participantA, B: null },
        frames: createEmptyFrames(leadSequence),
        stripSettings: createDefaultStripSettings(4),
        createdAt: now,
        updatedAt: now,
      };
      const doc: SessionDoc = {
        session,
        secrets: { A: hashToken(token) },
        rev: 1,
        reactions: [],
        meta: { createdAt: now, lastSeen: { A: now }, lastReactionAt: {} },
      };
      // Re-check under the per-code lock so a concurrent create cannot clobber.
      const saved = await store.withLock(code, async () => {
        if (await store.exists(code)) return false;
        await store.save(code, doc);
        return true;
      });
      if (saved) {
        savedDoc = doc;
        savedCode = code;
      }
    }

    if (!savedDoc) {
      throw new ApiError(500, 'CODE_GENERATION_FAILED', 'Unable to create a session code. Please try again.');
    }

    res.status(201).json({
      code: savedCode,
      role: 'A',
      token,
      session: buildView(savedDoc, 'A'),
      rev: savedDoc.rev,
    });
  } catch (err) {
    handleError(res, err);
  }
}
