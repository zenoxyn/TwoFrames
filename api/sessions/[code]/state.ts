import type { VercelRequest, VercelResponse } from '@vercel/node';
import { normalizeSessionCode } from '../../../src/utils/sessionLogic.js';
import { roleFromToken } from '../../_lib/auth.js';
import { ApiError } from '../../_lib/errors.js';
import {
  getBearerToken,
  getQueryValue,
  handleError,
  methodNotAllowed,
} from '../../_lib/http.js';
import { buildView, pruneReactions } from '../../_lib/session.js';
import { getStore } from '../../_lib/store.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    if (req.method !== 'GET') {
      methodNotAllowed(res);
      return;
    }
    const token = getBearerToken(req);
    if (!token) {
      throw new ApiError(401, 'UNAUTHORIZED', 'You are not a participant in this session.');
    }
    const code = normalizeSessionCode(getQueryValue(req, 'code') ?? '');
    if (!code) {
      throw new ApiError(404, 'NOT_FOUND', 'Session not found.');
    }
    const sinceRaw = Number(getQueryValue(req, 'since') ?? '');
    const since = Number.isFinite(sinceRaw) ? sinceRaw : 0;

    const store = getStore();
    const result = await store.withLock(code, async () => {
      const doc = await store.load(code);
      if (!doc) {
        throw new ApiError(404, 'NOT_FOUND', 'Session not found.');
      }
      const role = roleFromToken(doc.secrets, token);
      if (!role) {
        throw new ApiError(401, 'UNAUTHORIZED', 'You are not a participant in this session.');
      }
      const now = Date.now();
      // Heartbeat: touch lastSeen (persisted) without bumping rev.
      doc.meta.lastSeen[role] = now;
      pruneReactions(doc, now);
      await store.save(code, doc);
      if (since === doc.rev) {
        return { changed: false as const, rev: doc.rev };
      }
      return {
        changed: true as const,
        rev: doc.rev,
        session: buildView(doc, role, now),
        reactions: [...doc.reactions],
      };
    });

    res.status(200).json(result);
  } catch (err) {
    handleError(res, err);
  }
}
