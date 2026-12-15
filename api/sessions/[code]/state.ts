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

// Persist the poll heartbeat at most this often per role. The 10s
// connected window (api/_lib/session.ts CONNECTED_WINDOW_MS) leaves a
// >=6s margin over this throttle plus the 1s poll cadence.
const HEARTBEAT_PERSIST_INTERVAL_MS = 4_000;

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

    // Fast path (lock-free): load + authorize + compute the candidate view.
    // A poll normally costs one Redis GET; the lock and the full-document
    // SET below are taken only when the heartbeat is due for persistence.
    let doc = await store.load(code);
    if (!doc) {
      throw new ApiError(404, 'NOT_FOUND', 'Session not found.');
    }
    let role = roleFromToken(doc.secrets, token);
    if (!role) {
      throw new ApiError(401, 'UNAUTHORIZED', 'You are not a participant in this session.');
    }

    let now = Date.now();
    const storedLastSeen = doc.meta.lastSeen?.[role];
    // 0 is the explicit leave sentinel (session:leave; isConnectedAt
    // requires >0), not a stale timestamp: never resurrect it from a
    // racing poll. It is distinct from "missing" (undefined).
    const left = storedLastSeen === 0;
    const persistDue =
      !left &&
      (typeof storedLastSeen !== 'number' ||
        now - storedLastSeen >= HEARTBEAT_PERSIST_INTERVAL_MS);
    // Candidate heartbeat for THIS response's view, persisted or not.
    // When the save is skipped the stored copy stays <=4s stale; the 10s
    // connected window (CONNECTED_WINDOW_MS) absorbs that plus the 1s
    // poll cadence for a still-active poller.
    if (!left) {
      doc.meta.lastSeen[role] = now;
    }
    pruneReactions(doc, now);

    if (persistDue) {
      // Persist path only: reload under the lock so we never clobber a
      // concurrent mutation (or a leave that landed while waiting for
      // the lock) with the fast-path snapshot. Rev is left unchanged.
      const locked = await store.withLock(code, async () => {
        const fresh = await store.load(code);
        if (!fresh) {
          throw new ApiError(404, 'NOT_FOUND', 'Session not found.');
        }
        const freshRole = roleFromToken(fresh.secrets, token);
        if (!freshRole) {
          throw new ApiError(401, 'UNAUTHORIZED', 'You are not a participant in this session.');
        }
        const lockedNow = Date.now();
        const freshStoredLastSeen = fresh.meta.lastSeen?.[freshRole];
        pruneReactions(fresh, lockedNow);
        if (freshStoredLastSeen === 0) {
          return { doc: fresh, role: freshRole, left: true };
        }
        if (
          typeof freshStoredLastSeen === 'number' &&
          lockedNow - freshStoredLastSeen < HEARTBEAT_PERSIST_INTERVAL_MS
        ) {
          // A concurrent poll/mutation already touched this role.
          return { doc: fresh, role: freshRole, left: false };
        }
        fresh.meta.lastSeen[freshRole] = lockedNow;
        await store.save(code, fresh);
        return { doc: fresh, role: freshRole, left: false };
      });
      doc = locked.doc;
      role = locked.role;
      now = Date.now();
      if (!locked.left) {
        // Refresh the candidate for the view (view-only when the save
        // above was skipped, or already saved a few ms ago).
        doc.meta.lastSeen[role] = now;
      }
    }

    const result =
      since === doc.rev
        ? { changed: false as const, rev: doc.rev }
        : {
            changed: true as const,
            rev: doc.rev,
            session: buildView(doc, role, now),
            reactions: [...doc.reactions],
          };

    res.status(200).json(result);
  } catch (err) {
    handleError(res, err);
  }
}
